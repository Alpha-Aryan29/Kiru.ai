"""
Enrichment Service
══════════════════
Background task orchestrator — Option A (mutable incident + polling).

Flow:
  1. POST /scan             → response returned to client immediately (~1s)
  2. BackgroundTask fires   → enrich_incident() starts async (non-blocking)
  3.   expand_url()         → fetches page, follows redirects (network, 3–5s)
  4.   analyze_page_content() → pure Python scoring, zero LLM (~10ms)
  5.   update_incident()    → patches stored incident JSON
  6. GET /scan/{id}/status  → client polls, sees enrichment fields populate

enrichment_status lifecycle:
  None       → initial scan record (background task not yet started)
  "pending"  → fetch in progress
  "complete" → page analysis done, all page_* fields populated
  "failed"   → exception during fetch/analysis (incident not corrupted)
  "skipped"  → no URL present or input_type not eligible
"""

import re
import asyncio
from datetime import datetime, timezone
from typing import Optional

from app.detectors.link_expander import expand_url
from app.detectors.page_content_analyzer import analyze_page_content
from app.storage.incident_store import update_incident as _sync_update


def _should_enrich(input_type: str, content: str) -> bool:
    """Only email, url, and sms inputs that actually contain a URL are enriched."""
    if input_type not in {"url", "email", "sms"}:
        return False
    return bool(re.search(r'https?://', content))


def _extract_primary_url(content: str, input_type: str) -> Optional[str]:
    if input_type == "url":
        m = re.search(r'https?://\S+', content)
        return m.group(0).rstrip(".,);'\"") if m else content.strip()
    m = re.search(r'https?://\S+', content)
    return m.group(0).rstrip(".,);'\"") if m else None


async def _patch(scan_id: str, data: dict) -> None:
    """Async wrapper for sync file-based incident_store.update_incident."""
    await asyncio.to_thread(_sync_update, scan_id, data)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


async def enrich_incident(scan_id: str, input_type: str, content: str) -> None:
    """
    Called by FastAPI BackgroundTasks after the scan response is already sent.
    Updates the stored incident with page-level threat analysis.
    """
    if not _should_enrich(input_type, content):
        await _patch(scan_id, {
            "enrichment_status":       "skipped",
            "enrichment_completed_at": _now(),
        })
        return

    url = _extract_primary_url(content, input_type)
    if not url:
        await _patch(scan_id, {
            "enrichment_status":       "skipped",
            "enrichment_completed_at": _now(),
        })
        return

    # Mark in-progress — client can see "pending" via polling immediately
    await _patch(scan_id, {
        "enrichment_status":     "pending",
        "enrichment_started_at": _now(),
        "enrichment_url":        url,
    })

    try:
        expand_result = await expand_url(url)
        page_result   = analyze_page_content(expand_result)

        await _patch(scan_id, {
            "enrichment_status":       "complete",
            "enrichment_completed_at": _now(),
            "page_content_verdict":    page_result["verdict"],
            "page_content_signals":    page_result["signals"],
            "page_risk_score":         page_result["risk_score"],
            "page_title":              page_result.get("page_title", ""),
            "redirect_chain":          page_result.get("redirect_chain", []),
            "final_url":               page_result.get("final_url", ""),
            "page_fetch_error":        expand_result.get("error"),
            "page_status_code":        expand_result.get("status_code"),
            "page_redirected":         expand_result.get("redirected", False),
        })

    except Exception as exc:
        await _patch(scan_id, {
            "enrichment_status":       "failed",
            "enrichment_completed_at": _now(),
            "enrichment_error":        str(exc)[:400],
        })