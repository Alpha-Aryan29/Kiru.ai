"""
Campaign Clustering Service
═══════════════════════════
Groups related scans into attack campaigns using TF-IDF cosine similarity.
Zero LLM calls — pure scikit-learn.

Firestore output path: users/{uid}/campaigns/{campaign_id}
Each incident also gets a campaign_id field written back.
"""
import hashlib
from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Dict, List, Optional, Tuple

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from app.services.firebase_client import firestore_list, firestore_set

SIMILARITY_THRESHOLD = 0.35   # cosine similarity floor to group two scans
MIN_CLUSTER_SIZE     = 2      # minimum scans to form a named campaign
MAX_INCIDENTS        = 200    # how many recent incidents to pull


# ── Text builder ──────────────────────────────────────────────────────────────

def _build_text(inc: Dict) -> str:
    parts = [
        inc.get("content_preview", ""),
        inc.get("threat_type", ""),
        inc.get("input_type", ""),
        " ".join(inc.get("signals", []) or []),
        " ".join(inc.get("threats_detected", []) or []),
        inc.get("compound_threat_label", ""),
    ]
    return " ".join(p for p in parts if p).lower()


# ── Campaign ID ───────────────────────────────────────────────────────────────

def _campaign_id(scan_ids: List[str]) -> str:
    key = "|".join(sorted(scan_ids[:5]))
    return "camp_" + hashlib.md5(key.encode()).hexdigest()[:12]


# ── Dominant value helper ─────────────────────────────────────────────────────

def _dominant(values: List[str]) -> str:
    return Counter(v for v in values if v).most_common(1)[0][0] if values else "Unknown"


# ── Clustering — union-find on cosine similarity ──────────────────────────────

def _cluster(incidents: List[Dict]) -> List[List[int]]:
    if len(incidents) < MIN_CLUSTER_SIZE:
        return []

    texts = [_build_text(inc) for inc in incidents]

    try:
        vec    = TfidfVectorizer(max_features=500, stop_words="english", ngram_range=(1, 2), min_df=1)
        matrix = vec.fit_transform(texts)
        sim    = cosine_similarity(matrix)
    except Exception:
        return []

    n      = len(incidents)
    parent = list(range(n))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    def union(x: int, y: int) -> None:
        px, py = find(x), find(y)
        if px != py:
            parent[px] = py

    for i in range(n):
        for j in range(i + 1, n):
            if sim[i][j] >= SIMILARITY_THRESHOLD:
                # Only group scans of the same input_type
                if incidents[i].get("input_type") == incidents[j].get("input_type"):
                    union(i, j)

    groups: Dict[int, List[int]] = defaultdict(list)
    for i in range(n):
        groups[find(i)].append(i)

    return [g for g in groups.values() if len(g) >= MIN_CLUSTER_SIZE]


# ── Campaign document builder ─────────────────────────────────────────────────

def _build_campaign(
    indices: List[int],
    incidents: List[Dict],
    existing_id: Optional[str] = None,
) -> Tuple[str, Dict]:
    cluster     = [incidents[i] for i in indices]
    scan_ids    = [inc.get("scan_id") or inc.get("_doc_id", "") for inc in cluster]
    risk_scores = [float(inc.get("risk_score", 0)) for inc in cluster]
    verdicts    = [inc.get("verdict", "SAFE") for inc in cluster]
    timestamps  = sorted(t for inc in cluster if (t := inc.get("timestamp", "")))

    all_signals: List[str] = []
    for inc in cluster:
        all_signals.extend(inc.get("signals", []) or [])
    top_signals = [s for s, _ in Counter(all_signals).most_common(5)]

    _sev = {"HIGH": 4, "MEDIUM": 3, "LOW": 2, "SAFE": 1}
    worst_verdict = max(verdicts, key=lambda v: _sev.get(v, 0))

    cid = existing_id or _campaign_id(scan_ids)
    doc = {
        "campaign_id":    cid,
        "scan_count":     len(cluster),
        "scan_ids":       scan_ids,
        "threat_type":    _dominant([inc.get("threat_type", "") for inc in cluster]),
        "input_type":     _dominant([inc.get("input_type", "") for inc in cluster]),
        "verdict":        worst_verdict,
        "avg_risk_score": round(sum(risk_scores) / len(risk_scores), 1),
        "max_risk_score": round(max(risk_scores), 1),
        "top_signals":    top_signals,
        "first_seen":     timestamps[0] if timestamps else "",
        "last_seen":      timestamps[-1] if timestamps else "",
        "updated_at":     datetime.now(timezone.utc).isoformat(),
        "is_active":      True,
    }
    return cid, doc


# ── Main background task entry point ─────────────────────────────────────────

async def cluster_campaigns(
    user_id: str,
    new_scan_id: str,
    id_token: Optional[str] = None,
) -> None:
    """
    Background task — never raises.
    Reads incidents → clusters → writes campaigns → updates incidents.
    """
    try:
        incidents = await firestore_list(
            f"users/{user_id}/incidents",
            page_size=MAX_INCIDENTS,
            id_token=id_token,
        )
        print(f"[campaign] Incidents fetched: {len(incidents)}")
        if len(incidents) < MIN_CLUSTER_SIZE:
            return

        clusters = _cluster(incidents)
        print(f"[campaign] Clusters formed: {len(clusters)}")
        if not clusters:
            return

        # Build existing scan_id → campaign_id map
        existing_camps = await firestore_list(
            f"users/{user_id}/campaigns",
            page_size=100,
            id_token=id_token,
        )
        scan_to_camp: Dict[str, str] = {}
        for camp in existing_camps:
            for sid in camp.get("scan_ids", []):
                scan_to_camp[sid] = camp.get("campaign_id", "")

        for indices in clusters:
            cluster_incs = [incidents[i] for i in indices]
            scan_ids     = [inc.get("scan_id") or inc.get("_doc_id", "") for inc in cluster_incs]

            # Reuse existing campaign_id if any scan was already clustered
            existing_id = next(
                (scan_to_camp[sid] for sid in scan_ids if sid in scan_to_camp),
                None,
            )
            cid, doc = _build_campaign(indices, incidents, existing_id)

            # Write campaign document
            await firestore_set(f"users/{user_id}/campaigns/{cid}", doc, id_token=id_token)

            # Write campaign_id back onto each incident
            for inc in cluster_incs:
                if inc.get("campaign_id") != cid:
                    sid = inc.get("scan_id") or inc.get("_doc_id", "")
                    if sid:
                        await firestore_set(
                            f"users/{user_id}/incidents/{sid}",
                            {**{k: v for k, v in inc.items() if not k.startswith("_")}, "campaign_id": cid},
                            id_token=id_token,
                        )

    except Exception as e:
        print(f"[campaign_service] Clustering failed for {user_id}: {e}")