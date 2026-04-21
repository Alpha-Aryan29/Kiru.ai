import uuid
from datetime import datetime
import asyncio
from app.services.campaign_service import cluster_campaigns
from fastapi import APIRouter, HTTPException, Depends, Security, BackgroundTasks, Header
from fastapi.security.api_key import APIKeyHeader
from pydantic import BaseModel
from typing import Dict, Any, Optional
from app.config import settings

api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


def get_api_key(api_key: str = Security(api_key_header)):
    if settings.EXTENSION_API_KEY and api_key != settings.EXTENSION_API_KEY:
        raise HTTPException(status_code=401, detail="Invalid or missing API Key")
    return api_key


from app.models.schemas import (
    ScanResponse,
    FeatureWeight,
    ModuleResult,
    EnrichmentStatusResponse,
)
from app.agent.threat_agent import analyze
from app.storage.incident_store import save_incident, get_incident_by_id
from app.services.input_classifier import classify_input
from app.agent.fusion_engine import compute_fusion
from app.services.enrichment_service import enrich_incident  # ← NEW
import os
from app.detectors.mitre_classifier import map_to_mitre
from app.services.mitre_predictor import MITREMarkovChain


_chain = MITREMarkovChain()
_weights_path = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    "../../../data/mitre_weights.json",
)
try:
    _chain.load(_weights_path)
    print("MITRE prediction engine ready")
except Exception as e:
    print(f"MITRE weights not loaded: {e}")


# ── Raw detector imports (zero LLM calls) ─────────────────────────────────────
from app.detectors.url_analyzer import (
    extract_url_features,
    compute_url_risk_score,
    get_url_highlights,
    compute_url_confidence,
)
from app.detectors.phishing_detector import (
    extract_phishing_features,
    compute_phishing_risk,
    get_phishing_signals,
    compute_confidence,
)
from app.detectors.prompt_injection_detector import detect_prompt_injection
from app.detectors.anomaly_detector import detect as detect_anomaly
from app.detectors.brand_impersonation_detector import detect_brand_impersonation
from app.detectors.sms_analyzer import analyze_sms


router = APIRouter()

VALID_INPUT_TYPES = {"email", "url", "prompt", "login_log", "ai_text", "sms"}

SECONDARY_DETECTORS: dict[str, list[str]] = {
    "email": ["url", "prompt", "brand_impersonation"],
    "sms": ["url", "brand_impersonation"],
    "url": ["email"],
    "prompt": [],
    "ai_text": [],
    "login_log": [],
}


# ── Raw detector dispatcher — NO LLM, NO API calls ────────────────────────────


def _run_raw_detector(
    detector_type: str, content: str, input_type: str = ""
) -> dict | None:
    try:
        if detector_type == "url":
            import re

            if not re.search(r"https?://", content):
                return None
            url_match = re.search(r"https?://\S+", content)
            url = url_match.group(0) if url_match else content.strip()
            features = extract_url_features(url)
            risk_score, attributions, signals = compute_url_risk_score(features)
            threshold = 10 if input_type == "sms" else 15
            if risk_score < threshold:
                return None
            return {
                "threat_type": "Malicious URL",
                "risk_score": round(risk_score, 1),
                "confidence": compute_url_confidence(signals, risk_score),
                "signals": signals,
                "feature_weights": attributions,
            }

        elif detector_type == "email":
            features = extract_phishing_features(content)
            risk_score, attributions = compute_phishing_risk(features)
            if risk_score < 15:
                return None
            signals = get_phishing_signals(features)
            return {
                "threat_type": "Phishing Email / Message",
                "risk_score": round(risk_score, 1),
                "confidence": compute_confidence(signals, risk_score),
                "signals": signals,
                "feature_weights": attributions,
            }

        elif detector_type == "prompt":
            result = detect_prompt_injection(content)
            if float(result.get("risk_score", 0)) < 15:
                return None
            return {
                "threat_type": "Prompt Injection Attack",
                "risk_score": result["risk_score"],
                "confidence": result["confidence"],
                "signals": result["signals"],
                "feature_weights": result["matched_patterns"],
            }

        elif detector_type == "brand_impersonation":
            result = detect_brand_impersonation(content)
            if float(result.get("risk_score", 0)) < 15:
                return None
            return {
                "threat_type": "Brand Impersonation",
                "risk_score": result["risk_score"],
                "confidence": result["confidence"],
                "signals": result["signals"],
                "feature_weights": result["feature_weights"],
            }

        elif detector_type == "sms_message":
            result = analyze_sms(content)
            if float(result.get("risk_score", 0)) < 15:
                return None
            return {
                "threat_type": "Smishing / SMS Phishing",
                "risk_score": result["risk_score"],
                "confidence": result["confidence"],
                "signals": result["signals"],
                "feature_weights": result["feature_weights"],
            }

    except Exception:
        return None

    return None


# ── Request schemas ────────────────────────────────────────────────────────────


class ScanRequest(BaseModel):
    content: str
    input_type: str
    user_id: Optional[str] = None


class AutoScanRequest(BaseModel):
    input: str
    user_id: Optional[str] = None


# ── Core scan runner ───────────────────────────────────────────────────────────


async def _run_scan(
    input_type: str,
    content: str,
    run_fusion: bool = True,
    classifier_meta: dict = None,
) -> ScanResponse:

    scan_id = str(uuid.uuid4())
    timestamp = datetime.now().isoformat()

    primary_result = await analyze(input_type, content)

    all_detector_results = [primary_result]

    if run_fusion:
        secondary_types = SECONDARY_DETECTORS.get(input_type, [])
        loop = asyncio.get_event_loop()
        secondary_results = await asyncio.gather(
            *[
                loop.run_in_executor(
                    None, _run_raw_detector, sec_type, content, input_type
                )
                for sec_type in secondary_types
            ]
        )
        all_detector_results += [r for r in secondary_results if r is not None]

    fusion = compute_fusion(all_detector_results)

    detector_results = []
    for dr in all_detector_results:
        try:
            detector_results.append(
                ModuleResult(
                    threat_type=dr.get("threat_type", "Unknown"),
                    risk_score=float(dr.get("risk_score", 0)),
                    confidence=float(dr.get("confidence", 50)),
                    signals=dr.get("signals", []),
                )
            )
        except Exception:
            continue

    response = ScanResponse(
        scan_id=scan_id,
        input_type=input_type,
        threat_type=primary_result.get("threat_type", "Unknown"),
        verdict=fusion["fusion_verdict"],
        risk_score=float(fusion["fusion_score"]),
        confidence=float(primary_result.get("confidence", 50)),
        explanation=primary_result.get("explanation", "No explanation available."),
        signals=primary_result.get("signals", []),
        feature_weights=[
            FeatureWeight(**fw)
            for fw in primary_result.get("feature_weights", [])
            if isinstance(fw, dict) and "feature" in fw and "weight" in fw
        ],
        recommendations=primary_result.get("recommendations", []),
        highlighted_segments=primary_result.get("highlighted_segments", []),
        fusion_score=fusion["fusion_score"],
        fusion_verdict=fusion["fusion_verdict"],
        threats_detected=fusion["threats_detected"],
        per_module_scores=fusion["per_module_scores"],
        is_compound_threat=fusion["is_compound_threat"],
        compound_threat_label=fusion["compound_threat_label"],
        modules_triggered=fusion["modules_triggered"],
        detector_results=detector_results,
        timestamp=timestamp,
    )

    try:
        mitre_data = map_to_mitre(primary_result.get("threat_type", ""))
        if mitre_data:
            predictions = _chain.predict(mitre_data["tactic"], top_n=3)
            response.mitre_tactic = mitre_data["tactic"]
            response.mitre_stage = mitre_data["stage"]
            response.mitre_predictions = predictions
            response.mitre_source = {
                "method": "First-order Markov Chain",
                "data_source": "MITRE ATT&CK Enterprise CTI Dataset",
                "campaigns_analysed": _chain.total_campaigns,
                "methodology_citation": "Sheyner et al. — IEEE S&P 2002",
                "validation": "Wilson Score 95% CI + Chi-square testing",
                "data_url": "https://github.com/mitre/cti",
                "framework_url": "https://attack.mitre.org",
                "note": "Probabilities derived from real documented APT campaign sequences.",
            }
    except Exception:
        pass

    incident_data = {
        **response.model_dump(),
        "content_preview": content[:120] + ("..." if len(content) > 120 else ""),
    }
    if classifier_meta:
        incident_data["classifier_meta"] = classifier_meta

    save_incident(incident_data)
    return response


# ── Route 1: Auto-detect ───────────────────────────────────────────────────────


@router.options("/scan")
async def options_auto_scan():
    return {}


@router.post(
    "/scan",
    response_model=ScanResponse,
    summary="Auto-classify and analyze any threat input",
    description="""
Submit **any string** — no input type needed.

After the response is returned, a **background task** automatically fetches
any URL found in the input, analyzes the landing page, and enriches the stored
incident. Poll `GET /api/scan/{scan_id}/status` for the enriched result.
""",
)
async def auto_scan(
    request: AutoScanRequest,
    background_tasks: BackgroundTasks,  # ← NEW
    api_key: str = Depends(get_api_key),
    authorization: Optional[str] = Header(None),
):
    if not request.input.strip():
        raise HTTPException(status_code=400, detail="Input cannot be empty.")

    classification = classify_input(request.input)
    input_type = classification["input_type"]
    if request.user_id:
        print(f"\n{'=' * 50}")
        print(f"  FIREBASE UID : {request.user_id!r}")  # !r shows None vs empty string
        print(f"  input_type   : {input_type}")
        print(f"{'=' * 50}\n")
    response = await _run_scan(
        input_type=input_type,
        content=request.input,
        run_fusion=True,
        classifier_meta=classification,
    )

    # Fire background enrichment — client already has the response          ← NEW
    background_tasks.add_task(
        enrich_incident, response.scan_id, input_type, request.input
    )
    if request.user_id:
        id_token = authorization.replace("Bearer ", "") if authorization else None
        background_tasks.add_task(
            cluster_campaigns, request.user_id, response.scan_id, id_token
        )
    return response


# ── Route 2: Legacy typed ──────────────────────────────────────────────────────


@router.post(
    "/scan/typed",
    response_model=ScanResponse,
    summary="[Legacy] Analyze with explicit input_type",
)
async def scan_typed(
    request: ScanRequest,
    background_tasks: BackgroundTasks,  # ← NEW
    api_key: str = Depends(get_api_key),
):
    if not request.content.strip():
        raise HTTPException(status_code=400, detail="Content cannot be empty.")

    if request.input_type not in VALID_INPUT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"input_type must be one of: {', '.join(sorted(VALID_INPUT_TYPES))}",
        )

    response = await _run_scan(
        input_type=request.input_type,
        content=request.content,
        run_fusion=True,
    )

    # Fire background enrichment                                             ← NEW
    background_tasks.add_task(
        enrich_incident, response.scan_id, request.input_type, request.content
    )
    return response


# ── Route 3: Enrichment status polling ────────────────────────────────────────  ← NEW ROUTE


@router.get(
    "/scan/{scan_id}/status",
    response_model=EnrichmentStatusResponse,
    summary="Poll enrichment status for a completed scan",
    description="""
Poll after receiving a scan response to check background link-chain enrichment.

**enrichment_status values:**
- `null`      — scan just created, background task not yet started
- `pending`   — page fetch in progress (poll again in ~2s)
- `complete`  — page analysis done; all `page_*` fields are now populated
- `failed`    — fetch/analysis error; `enrichment_error` contains details
- `skipped`   — no URL in input or input_type not eligible (prompt/ai_text/login_log)
""",
)
async def get_scan_status(
    scan_id: str,
    api_key: str = Depends(get_api_key),
):
    incident = get_incident_by_id(scan_id)
    if not incident:
        raise HTTPException(status_code=404, detail=f"Scan '{scan_id}' not found.")

    return EnrichmentStatusResponse(
        scan_id=scan_id,
        verdict=incident.get("verdict"),
        risk_score=incident.get("risk_score"),
        enrichment_status=incident.get("enrichment_status"),
        enrichment_url=incident.get("enrichment_url"),
        enrichment_started_at=incident.get("enrichment_started_at"),
        enrichment_completed_at=incident.get("enrichment_completed_at"),
        page_content_verdict=incident.get("page_content_verdict"),
        page_content_signals=incident.get("page_content_signals", []),
        page_risk_score=incident.get("page_risk_score"),
        page_title=incident.get("page_title"),
        redirect_chain=incident.get("redirect_chain", []),
        final_url=incident.get("final_url"),
        enrichment_error=incident.get("enrichment_error"),
    )
