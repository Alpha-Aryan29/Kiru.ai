import json
import os
from typing import Dict, Any, Optional
from app.config import settings

# File path for user subscription data
USER_STORE_FILE = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data", "users.json"
)

FREE_TIER_SCANS = 20
PAID_TIER_SCANS = 200


def _load() -> Dict[str, Any]:
    """Load all user subscription data from JSON file."""
    if not os.path.exists(USER_STORE_FILE):
        os.makedirs(os.path.dirname(USER_STORE_FILE), exist_ok=True)
        return {}
    with open(USER_STORE_FILE, "r") as f:
        try:
            return json.load(f)
        except json.JSONDecodeError:
            return {}


def _save(data: Dict[str, Any]) -> None:
    """Save user subscription data to JSON file."""
    os.makedirs(os.path.dirname(USER_STORE_FILE), exist_ok=True)
    with open(USER_STORE_FILE, "w") as f:
        json.dump(data, f, indent=2)


def get_or_create_user(firebase_uid: str) -> Dict[str, Any]:
    """Get existing user or create with free tier defaults."""
    users = _load()
    if firebase_uid not in users:
        users[firebase_uid] = {
            "firebase_uid": firebase_uid,
            "tier": "free",
            "scans_used": 0,
            "scans_limit": FREE_TIER_SCANS,
            "total_purchased": 0,
            "payment_ids": [],
            "created_at": None,
            "updated_at": None,
        }
        _save(users)
    return users[firebase_uid]


def get_user(firebase_uid: str) -> Optional[Dict[str, Any]]:
    """Get user subscription data. Returns None if not found."""
    users = _load()
    return users.get(firebase_uid)


def consume_scan(firebase_uid: str) -> Dict[str, Any]:
    """Increment scan count for a user. Returns updated user data."""
    users = _load()
    user = get_or_create_user(firebase_uid)
    users[firebase_uid] = user  # ensure exists
    users[firebase_uid]["scans_used"] = users[firebase_uid].get("scans_used", 0) + 1
    from datetime import datetime

    users[firebase_uid]["updated_at"] = datetime.utcnow().isoformat()
    _save(users)
    return users[firebase_uid]


def add_paid_scans(
    firebase_uid: str, payment_id: str, scans_added: int = PAID_TIER_SCANS
) -> Dict[str, Any]:
    """Add paid scans to a user's account after successful payment."""
    users = _load()
    user = get_or_create_user(firebase_uid)
    users[firebase_uid] = user

    # Avoid duplicate payment processing
    if payment_id in users[firebase_uid].get("payment_ids", []):
        return users[firebase_uid]

    users[firebase_uid]["scans_limit"] = (
        users[firebase_uid].get("scans_limit", 0) + scans_added
    )
    users[firebase_uid]["total_purchased"] = (
        users[firebase_uid].get("total_purchased", 0) + scans_added
    )
    users[firebase_uid]["tier"] = "paid"
    if "payment_ids" not in users[firebase_uid]:
        users[firebase_uid]["payment_ids"] = []
    users[firebase_uid]["payment_ids"].append(payment_id)
    from datetime import datetime

    users[firebase_uid]["updated_at"] = datetime.utcnow().isoformat()
    _save(users)
    return users[firebase_uid]


def can_scan(firebase_uid: str) -> bool:
    """Check if user has remaining scans."""
    user = get_or_create_user(firebase_uid)
    return user.get("scans_used", 0) < user.get("scans_limit", FREE_TIER_SCANS)


def get_scan_status(firebase_uid: str) -> Dict[str, Any]:
    """Get current scan usage status for a user."""
    user = get_or_create_user(firebase_uid)
    scans_used = user.get("scans_used", 0)
    scans_limit = user.get("scans_limit", FREE_TIER_SCANS)
    return {
        "firebase_uid": firebase_uid,
        "tier": user.get("tier", "free"),
        "scans_used": scans_used,
        "scans_limit": scans_limit,
        "scans_remaining": max(0, scans_limit - scans_used),
        "total_purchased": user.get("total_purchased", 0),
    }
