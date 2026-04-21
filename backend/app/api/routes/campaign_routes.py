"""
Campaign Routes
═══════════════
GET /api/campaigns              — list all campaigns for a user
GET /api/campaigns/{campaign_id} — single campaign + linked scan summaries
"""
from fastapi import APIRouter, HTTPException, Depends, Query, Header
from typing import Optional

from app.services.firebase_client import firestore_list, firestore_get
from app.api.routes.scan import get_api_key
from fastapi import BackgroundTasks
from app.services.campaign_service import cluster_campaigns
router = APIRouter()


@router.get(
    "/campaigns",
    summary="List all attack campaigns detected for a user",
    description="""
Returns campaigns — groups of related scans clustered by TF-IDF similarity.
Pass the Firebase UID as `user_id` query param.
Campaigns are updated in the background after every scan.
""",
)
async def list_campaigns(
    user_id: str = Query(..., description="Firebase UID"),
    api_key: str = Depends(get_api_key),
    authorization: Optional[str] = Header(None),
):
    id_token  = authorization.replace("Bearer ", "") if authorization else None
    campaigns = await firestore_list(f"users/{user_id}/campaigns", page_size=50, id_token=id_token)

    if not campaigns:
        return {"campaigns": [], "total": 0, "user_id": user_id}

    campaigns.sort(key=lambda c: c.get("last_seen", ""), reverse=True)
    return {"campaigns": campaigns, "total": len(campaigns), "user_id": user_id}

@router.post(
    "/campaigns/rebuild",
    summary="Force re-cluster all incidents for a user",
)
async def rebuild_campaigns(
    background_tasks: BackgroundTasks,
    user_id: str = Query(..., description="Firebase UID"),
    api_key: str = Depends(get_api_key),
    authorization: Optional[str] = Header(None),
):
    id_token = authorization.replace("Bearer ", "") if authorization else None
    background_tasks.add_task(cluster_campaigns, user_id, "manual_rebuild", id_token)
    return {"status": "rebuild triggered", "user_id": user_id}

@router.get(
    "/campaigns/{campaign_id}",
    summary="Get single campaign with full scan summaries",
)
async def get_campaign(
    campaign_id: str,
    user_id: str = Query(..., description="Firebase UID"),
    api_key: str = Depends(get_api_key),
    authorization: Optional[str] = Header(None),
):
    id_token = authorization.replace("Bearer ", "") if authorization else None
    campaign = await firestore_get(f"users/{user_id}/campaigns/{campaign_id}", id_token=id_token)

    if not campaign:
        raise HTTPException(status_code=404, detail=f"Campaign '{campaign_id}' not found.")

    # Fetch linked scan summaries (cap at 20 to limit reads)
    scan_summaries = []
    for sid in campaign.get("scan_ids", [])[:20]:
        inc = await firestore_get(f"users/{user_id}/incidents/{sid}", id_token=id_token)
        if inc:
            scan_summaries.append({
                "scan_id":         inc.get("scan_id", sid),
                "input_type":      inc.get("input_type", ""),
                "threat_type":     inc.get("threat_type", ""),
                "verdict":         inc.get("verdict", "SAFE"),
                "risk_score":      inc.get("risk_score", 0),
                "timestamp":       inc.get("timestamp", ""),
                "content_preview": inc.get("content_preview", ""),
                "signals":         inc.get("signals", []),
            })

    return {**campaign, "scan_summaries": scan_summaries}


@router.get(
    "/campaigns/local",
    summary="List campaigns from local incident store (no auth required — for browser extension)",
    description="""
Clusters the local `data/incidents.json` store using TF-IDF cosine similarity
and returns active campaigns. Does **not** require Firebase auth or a user_id.
Designed for the browser extension to query without a login session.
""",
)
async def list_local_campaigns(
    limit: int = 10,
    min_risk: int = 0,
):
    """
    Returns at most `limit` campaigns from the local incident file,
    optionally filtered by min avg_risk_score.
    Each campaign includes: campaign_id, scan_count, threat_type, verdict,
    avg_risk_score, max_risk_score, top_signals, first_seen, last_seen,
    attack_chain (derived from incident input_types).
    """
    from collections import Counter, defaultdict
    from datetime import datetime, timezone
    import hashlib, numpy as np

    try:
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics.pairwise import cosine_similarity
    except ImportError:
        return {"campaigns": [], "total": 0, "source": "local"}

    from app.storage.incident_store import get_incidents

    incidents = get_incidents(limit=200)
    if len(incidents) < 2:
        return {"campaigns": [], "total": 0, "source": "local"}

    # ── Build texts ──────────────────────────────────────────────────────────
    def _text(inc):
        return " ".join(filter(None, [
            inc.get("content_preview", ""),
            inc.get("threat_type", ""),
            inc.get("input_type", ""),
            " ".join(inc.get("signals", []) or []),
            " ".join(inc.get("threats_detected", []) or []),
            inc.get("compound_threat_label", ""),
        ])).lower()

    texts = [_text(i) for i in incidents]

    try:
        vec = TfidfVectorizer(max_features=500, stop_words="english",
                              ngram_range=(1, 2), min_df=1)
        mat = vec.fit_transform(texts)
        sim = cosine_similarity(mat)
    except Exception:
        return {"campaigns": [], "total": 0, "source": "local"}

    # ── Union-Find clustering ────────────────────────────────────────────────
    n = len(incidents)
    parent = list(range(n))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(x, y):
        px, py = find(x), find(y)
        if px != py:
            parent[px] = py

    THRESHOLD = 0.35
    for i in range(n):
        for j in range(i + 1, n):
            if sim[i][j] >= THRESHOLD:
                if incidents[i].get("input_type") == incidents[j].get("input_type"):
                    union(i, j)

    groups = defaultdict(list)
    for i in range(n):
        groups[find(i)].append(i)

    clusters = [g for g in groups.values() if len(g) >= 2]
    if not clusters:
        return {"campaigns": [], "total": 0, "source": "local"}

    # ── Build campaign summaries ─────────────────────────────────────────────
    def _dominant(vals):
        counts = Counter(v for v in vals if v)
        return counts.most_common(1)[0][0] if counts else "Unknown"

    def _rel_time(ts_str):
        """Return human-readable 'N days ago' string."""
        if not ts_str:
            return "Unknown"
        try:
            ts = datetime.fromisoformat(ts_str.replace("Z", "+00:00"))
            delta = datetime.now(timezone.utc) - ts
            days = delta.days
            if days == 0:
                hours = delta.seconds // 3600
                return f"{hours} hour{'s' if hours != 1 else ''} ago"
            return f"{days} day{'s' if days != 1 else ''} ago"
        except Exception:
            return "Unknown"

    def _stage_label(verdict, scan_count, last_seen):
        """Heuristic campaign stage label."""
        try:
            ts = datetime.fromisoformat(last_seen.replace("Z", "+00:00"))
            hours_since = (datetime.now(timezone.utc) - ts).total_seconds() / 3600
        except Exception:
            hours_since = 999
        if verdict in ("HIGH", "CRITICAL") and scan_count >= 5 and hours_since < 24:
            return "Escalating"
        if scan_count >= 10:
            return "Large Campaign"
        if hours_since < 6:
            return "Active — Recent"
        if hours_since < 48:
            return "Active"
        return "Observed"

    def _attack_chain(cluster_incs):
        """Build a human-readable attack chain from input_types + threat_types."""
        seen = []
        type_map = {
            "email": "Email Lure", "url": "Malicious URL",
            "attachment": "Payload Drop", "prompt": "Prompt Injection",
            "login_log": "Credential Harvest", "ai_text": "AI-Crafted Content",
        }
        for inc in sorted(cluster_incs, key=lambda x: x.get("timestamp", "")):
            label = type_map.get(inc.get("input_type", ""), inc.get("input_type", "Unknown"))
            if not seen or seen[-1] != label:
                seen.append(label)
        return " → ".join(seen) if seen else "Unknown"

    _sev = {"HIGH": 4, "MEDIUM": 3, "LOW": 2, "SAFE": 1}

    campaigns_out = []
    for indices in clusters:
        cluster_incs = [incidents[i] for i in indices]
        scan_ids = [inc.get("scan_id", "") for inc in cluster_incs]
        risk_scores = [float(inc.get("risk_score", 0)) for inc in cluster_incs]
        verdicts = [inc.get("verdict", "SAFE") for inc in cluster_incs]
        timestamps = sorted(t for inc in cluster_incs if (t := inc.get("timestamp", "")))

        all_signals = []
        for inc in cluster_incs:
            all_signals.extend(inc.get("signals", []) or [])
        top_signals = [s for s, _ in Counter(all_signals).most_common(4)]

        worst_verdict = max(verdicts, key=lambda v: _sev.get(v, 0))
        avg_risk = round(sum(risk_scores) / len(risk_scores), 1)

        if avg_risk < min_risk:
            continue

        cid = "camp_" + hashlib.md5("|".join(sorted(scan_ids[:5])).encode()).hexdigest()[:10]
        first_seen = timestamps[0] if timestamps else ""
        last_seen = timestamps[-1] if timestamps else ""

        campaigns_out.append({
            "campaign_id":       cid,
            "scan_count":        len(cluster_incs),
            "threat_type":       _dominant([inc.get("threat_type", "") for inc in cluster_incs]),
            "input_type":        _dominant([inc.get("input_type", "") for inc in cluster_incs]),
            "verdict":           worst_verdict,
            "avg_risk_score":    avg_risk,
            "max_risk_score":    round(max(risk_scores), 1),
            "top_signals":       top_signals,
            "attack_chain":      _attack_chain(cluster_incs),
            "first_seen":        first_seen,
            "first_seen_rel":    _rel_time(first_seen),
            "last_seen":         last_seen,
            "last_seen_rel":     _rel_time(last_seen),
            "stage":             _stage_label(worst_verdict, len(cluster_incs), last_seen),
            "is_active":         True,
        })

    # Sort by max risk, descending
    campaigns_out.sort(key=lambda c: c["max_risk_score"], reverse=True)

    return {
        "campaigns": campaigns_out[:limit],
        "total":     len(campaigns_out),
        "source":    "local",
    }