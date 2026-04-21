"""
Sandbox Simulation Route
POST /api/sandbox/simulate  — multipart/form-data upload
Runs static attachment analysis + behavioral sandbox simulation.
"""

import io
import re
import uuid
import zipfile
from datetime import datetime
from typing import Optional

from fastapi import (
    APIRouter,
    UploadFile,
    File,
    Form,
    HTTPException,
    Depends,
    Header,
)
from fastapi.responses import JSONResponse

from app.api.routes.scan import get_api_key
from app.detectors.attachment_analyzer import analyze_attachment
from app.detectors.sandbox_simulator import simulate_behavior
from app.storage.incident_store import save_incident

router = APIRouter()

MAX_FILE_SIZE_MB = 15  # slightly larger than static scan since simulation has its own limit display


def _extract_urls_from_file_result(file_result: dict) -> list:
    """Pull URLs out of the static scan file_metadata."""
    return file_result.get("file_metadata", {}).get("urls_found", [])


@router.post(
    "/sandbox/simulate",
    summary="Simulate attachment behavior in an isolated sandbox",
    description="""
Upload any file (PDF, DOCX, XLSX, ZIP, executable, script, image) to run
a **behavioral sandbox simulation**.

**Two-phase analysis:**
1. Static analysis — file-level checks (macros, MIME mismatch, double extensions, dangerous types)
2. Dynamic simulation — deterministic behavior timeline generation (process spawning, network beacons,
   registry writes, C2 communications, etc.) mapped to MITRE ATT&CK tactics

Returns a full behavioral report with timeline events, risk score, verdict, MITRE tactics, and remediation.

> Note: This is a **rule-based simulation** (no actual code execution). It models realistic malware
> behavior patterns based on static file characteristics and known threat actor techniques.
""",
)
async def simulate_sandbox(
    file: UploadFile = File(...),
    user_id: Optional[str] = Form(None),
    api_key: str = Depends(get_api_key),
    authorization: Optional[str] = Header(None),
):
    # ── Read + validate ────────────────────────────────────────────────────
    data = await file.read()
    size_mb = len(data) / (1024 * 1024)
    if size_mb > MAX_FILE_SIZE_MB:
        raise HTTPException(
            status_code=413,
            detail=f"File too large ({size_mb:.1f} MB). Maximum for sandbox simulation is {MAX_FILE_SIZE_MB} MB.",
        )

    if not data:
        raise HTTPException(status_code=400, detail="Empty file.")

    filename = file.filename or "unknown"
    mime_type = file.content_type or ""

    # ── Phase 1: Static analysis ───────────────────────────────────────────
    static_result = analyze_attachment(filename, data, mime_type)
    static_risk   = static_result.get("risk_score", 0)
    static_signals = static_result.get("signals", [])
    urls_found     = _extract_urls_from_file_result(static_result)

    # ── Phase 2: Behavioral simulation ────────────────────────────────────
    sandbox_report = simulate_behavior(
        filename=filename,
        data=data,
        mime_type=mime_type,
        attachment_signals=static_signals,
        attachment_risk=static_risk,
        urls_found=urls_found,
    )

    # ── Build response ──────────────────────────────────────────────────────
    scan_id   = str(uuid.uuid4())
    timestamp = datetime.now().isoformat()

    response = {
        "scan_id":    scan_id,
        "timestamp":  timestamp,
        "input_type": "sandbox",
        "filename":   filename,
        "mime_type":  mime_type,
        "size_kb":    round(len(data) / 1024, 1),
        # Sandbox simulation output
        "sandbox_os":                  sandbox_report["sandbox_os"],
        "sandbox_duration_ms":         sandbox_report["sandbox_duration_ms"],
        "timeline":                    sandbox_report["timeline"],
        "behaviors_count":             sandbox_report["behaviors_count"],
        "suspicious_behaviors_count":  sandbox_report["suspicious_behaviors_count"],
        "top_tactics":                 sandbox_report["top_tactics"],
        "risk_score":                  sandbox_report["risk_score"],
        "verdict":                     sandbox_report["verdict"],
        "sandbox_verdict_label":       sandbox_report["sandbox_verdict_label"],
        "explanation":                 sandbox_report["explanation"],
        "recommendations":             sandbox_report["recommendations"],
        # Static analysis carried through for reference
        "static_risk_score": static_risk,
        "static_signals":    static_signals,
        "file_metadata":     static_result.get("file_metadata", {
            "filename":  filename,
            "file_type": sandbox_report["file_type"],
            "size_kb":   round(len(data) / 1024, 1),
            "mime_type": mime_type,
            "urls_found": urls_found,
        }),
    }

    # Persist as incident for dashboard visibility
    if user_id:
        incident = {
            **response,
            "user_id": user_id,
            "content_preview": f"[Sandbox] {filename} ({round(len(data)/1024, 1)} KB) — {sandbox_report['verdict']}",
            "threat_type": "Sandbox Simulation",
        }
        save_incident(incident)

    return JSONResponse(content=response)
