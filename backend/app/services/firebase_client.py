"""
Firestore REST API client — zero firebase-admin dependency.
Handles all Firestore read/write via raw HTTPS calls.
"""
import httpx
from typing import Any, Dict, List, Optional
from app.config import settings

_BASE = (
    f"https://firestore.googleapis.com/v1/projects/{settings.FIREBASE_PROJECT_ID}"
    f"/databases/(default)/documents"
)


def _to_fs(v: Any) -> Dict:
    if v is None:               return {"nullValue": None}
    if isinstance(v, bool):     return {"booleanValue": v}
    if isinstance(v, int):      return {"integerValue": str(v)}
    if isinstance(v, float):    return {"doubleValue": v}
    if isinstance(v, str):      return {"stringValue": v}
    if isinstance(v, list):     return {"arrayValue": {"values": [_to_fs(i) for i in v]}}
    if isinstance(v, dict):     return {"mapValue": {"fields": {k: _to_fs(val) for k, val in v.items()}}}
    return {"stringValue": str(v)}


def _from_fs(v: Dict) -> Any:
    if "nullValue"      in v: return None
    if "booleanValue"   in v: return v["booleanValue"]
    if "integerValue"   in v: return int(v["integerValue"])
    if "doubleValue"    in v: return v["doubleValue"]
    if "stringValue"    in v: return v["stringValue"]
    if "timestampValue" in v: return v["timestampValue"]
    if "arrayValue"     in v: return [_from_fs(i) for i in v.get("arrayValue", {}).get("values", [])]
    if "mapValue"       in v: return {k: _from_fs(val) for k, val in v.get("mapValue", {}).get("fields", {}).items()}
    return None


def _doc_to_dict(doc: Dict) -> Dict:
    d = {k: _from_fs(v) for k, v in doc.get("fields", {}).items()}
    d["_doc_id"] = doc.get("name", "").split("/")[-1]
    return d


async def firestore_list(
    path: str,
    page_size: int = 100,
    id_token: Optional[str] = None,
) -> List[Dict]:
    url     = f"{_BASE}/{path}"
    params  = {"pageSize": page_size, "key": settings.FIREBASE_API_KEY}
    headers = {"Authorization": f"Bearer {id_token}"} if id_token else {}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code != 200:
                return []
            return [_doc_to_dict(d) for d in resp.json().get("documents", [])]
    except Exception:
        return []


async def firestore_get(
    path: str,
    id_token: Optional[str] = None,
) -> Optional[Dict]:
    url     = f"{_BASE}/{path}"
    params  = {"key": settings.FIREBASE_API_KEY}
    headers = {"Authorization": f"Bearer {id_token}"} if id_token else {}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code != 200:
                return None
            return _doc_to_dict(resp.json())
    except Exception:
        return None


async def firestore_set(
    path: str,
    data: Dict,
    id_token: Optional[str] = None,
) -> bool:
    url     = f"{_BASE}/{path}"
    params  = {"key": settings.FIREBASE_API_KEY}
    headers = {"Content-Type": "application/json"}
    if id_token:
        headers["Authorization"] = f"Bearer {id_token}"
    body = {"fields": {k: _to_fs(v) for k, v in data.items()}}
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            resp = await client.patch(url, json=body, params=params, headers=headers)
            return resp.status_code in (200, 201)
    except Exception:
        return False