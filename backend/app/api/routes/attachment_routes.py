"""
Attachment Scan Route
POST /api/scan/attachment  — multipart/form-data upload
Extracts text from files and runs through the full /api/scan threat pipeline.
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
    BackgroundTasks,
)
from fastapi.responses import JSONResponse

from app.api.routes.scan import get_api_key, _run_scan
from app.detectors.attachment_analyzer import analyze_attachment
from app.storage.incident_store import save_incident
from app.services.enrichment_service import enrich_incident

router = APIRouter()

MAX_FILE_SIZE_MB = 10


def _extract_text_from_file(filename: str, data: bytes) -> str:
    """Extract readable text from PDF, DOCX, XLSX, or raw bytes."""
    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    text = ""

    if ext == "pdf":
        try:
            import pdfplumber

            with pdfplumber.open(io.BytesIO(data)) as pdf:
                for page in pdf.pages:
                    page_text = page.extract_text() or ""
                    text += page_text + "\n"
        except Exception:
            try:
                from pypdf import PdfReader

                reader = PdfReader(io.BytesIO(data))
                for page in reader.pages:
                    text += page.extract_text() or ""
            except Exception:
                text = data.decode("latin-1", errors="replace")

    elif ext in ("docx", "docm"):
        try:
            from docx import Document

            doc = Document(io.BytesIO(data))
            text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        except Exception:
            if zipfile.is_zipfile(io.BytesIO(data)):
                with zipfile.ZipFile(io.BytesIO(data)) as zf:
                    for name in zf.namelist():
                        if name.endswith(".xml"):
                            try:
                                content = zf.read(name).decode(
                                    "utf-8", errors="replace"
                                )
                                parts = re.findall(r"<w:t[^>]*>([^<]*)</w:t>", content)
                                text += " ".join(parts) + "\n"
                            except Exception:
                                continue

    elif ext in ("xlsx", "xlsm"):
        try:
            import openpyxl

            wb = openpyxl.load_workbook(
                io.BytesIO(data), read_only=True, data_only=True
            )
            for ws in wb.worksheets:
                for row in ws.iter_rows(values_only=True):
                    row_text = " ".join(str(c) for c in row if c is not None)
                    if row_text.strip():
                        text += row_text + "\n"
        except Exception:
            pass

    if not text.strip():
        text = data.decode("latin-1", errors="replace")

    return text


@router.post(
    "/scan/attachment",
    summary="Analyze a file attachment for malware, macros, and phishing",
    description="""
Upload any file attachment (PDF, DOCX, XLSX, ZIP, image) for deep static analysis.

**Two-phase analysis:**
1. File-level: macros, MIME mismatch, double extensions, dangerous types
2. Content-level: extracted text runs through full /api/scan threat pipeline
""",
)
async def scan_attachment(
    file: UploadFile = File(...),
    user_id: Optional[str] = Form(None),
    background_tasks: BackgroundTasks = None,
    api_key: str = Depends(get_api_key),
    authorization: Optional[str] = Header(None),
):
    data = await file.read()
    size_mb = len(data) / (1024 * 1024)
    if size_mb > MAX_FILE_SIZE_MB:
        raise HTTPException(
            status_code=413,
            detail=f"File too large ({size_mb:.1f} MB). Maximum is {MAX_FILE_SIZE_MB} MB.",
        )

    if not data:
        raise HTTPException(status_code=400, detail="Empty file.")

    filename = file.filename or "unknown"
    mime_type = file.content_type or ""

    # Phase 1: File-level analysis (macros, MIME, extensions)
    file_result = analyze_attachment(filename, data, mime_type)

    # Phase 2: Extract text and run through full scan pipeline
    extracted_text = _extract_text_from_file(filename, data)

    if extracted_text.strip():
        scan_response = await _run_scan(
            input_type="email",
            content=extracted_text,
            run_fusion=True,
        )

        # Merge scan results with file metadata
        detector_results = [
            dr.model_dump() if hasattr(dr, "model_dump") else dr
            for dr in scan_response.detector_results
        ]

        response = {
            "scan_id": scan_response.scan_id,
            "input_type": "attachment",
            "timestamp": scan_response.timestamp,
            "threat_type": scan_response.threat_type,
            "verdict": scan_response.verdict,
            "risk_score": max(
                scan_response.risk_score, file_result.get("risk_score", 0)
            ),
            "confidence": scan_response.confidence,
            "explanation": scan_response.explanation,
            "signals": list(
                dict.fromkeys(scan_response.signals + file_result.get("signals", []))
            ),
            "feature_weights": [
                fw.model_dump() if hasattr(fw, "model_dump") else fw
                for fw in scan_response.feature_weights
            ],
            "recommendations": list(
                dict.fromkeys(
                    scan_response.recommendations
                    + file_result.get("recommendations", [])
                )
            ),
            "highlighted_segments": scan_response.highlighted_segments,
            "fusion_score": scan_response.fusion_score,
            "fusion_verdict": scan_response.fusion_verdict,
            "threats_detected": scan_response.threats_detected,
            "per_module_scores": scan_response.per_module_scores,
            "is_compound_threat": scan_response.is_compound_threat,
            "compound_threat_label": scan_response.compound_threat_label,
            "modules_triggered": scan_response.modules_triggered,
            "detector_results": detector_results,
            "file_metadata": file_result.get("file_metadata", {}),
            "mitre_tactic": scan_response.mitre_tactic,
            "mitre_stage": scan_response.mitre_stage,
            "mitre_total_stages": scan_response.mitre_total_stages,
            "enrichment_status": None,
        }

        if background_tasks and user_id:
            id_token = authorization.replace("Bearer ", "") if authorization else None
            background_tasks.add_task(
                enrich_incident, scan_response.scan_id, "email", extracted_text
            )
    else:
        scan_id = str(uuid.uuid4())
        response = {
            "scan_id": scan_id,
            "input_type": "attachment",
            "timestamp": datetime.now().isoformat(),
            **file_result,
        }

    if user_id:
        incident = {
            **response,
            "user_id": user_id,
            "content_preview": f"Attachment: {filename} ({file_result.get('file_metadata', {}).get('size_kb', 0)} KB)",
        }
        save_incident(incident)

    return JSONResponse(content=response)
