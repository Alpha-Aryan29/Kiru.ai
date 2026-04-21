"""
Incident Store
══════════════
Changes from original:
  + threading.Lock on _load/_save — prevents JSON corruption when multiple
    background enrichment tasks patch different incidents simultaneously
  + update_incident(scan_id, patch) — sync, called via asyncio.to_thread()
    from enrichment_service
"""

import json
import os
import threading
from typing import List, Dict, Any

from app.config import settings

_lock = threading.Lock()   # guards concurrent read/write from background tasks


def _load() -> List[Dict]:
    with _lock:
        if not os.path.exists(settings.INCIDENTS_FILE):
            os.makedirs(os.path.dirname(settings.INCIDENTS_FILE), exist_ok=True)
            return []
        with open(settings.INCIDENTS_FILE, "r") as f:
            try:
                return json.load(f)
            except json.JSONDecodeError:
                return []


def _save(incidents: List[Dict]) -> None:
    with _lock:
        os.makedirs(os.path.dirname(settings.INCIDENTS_FILE), exist_ok=True)
        with open(settings.INCIDENTS_FILE, "w") as f:
            json.dump(incidents, f, indent=2)


def save_incident(data: Dict[str, Any]) -> None:
    incidents = _load()
    incidents.insert(0, data)
    _save(incidents[:500])


def get_incidents(limit: int = 50) -> List[Dict]:
    return _load()[:limit]


def get_incident_by_id(scan_id: str) -> Dict | None:
    return next((i for i in _load() if i.get("scan_id") == scan_id), None)


def update_incident(scan_id: str, patch: Dict[str, Any]) -> bool:
    """
    Patch specific fields of an existing incident in-place.
    Sync — called via asyncio.to_thread() from async enrichment_service.
    Returns True if found and patched, False if scan_id not found.
    """
    incidents = _load()
    for incident in incidents:
        if incident.get("scan_id") == scan_id:
            incident.update(patch)
            _save(incidents)
            return True
    return False