import re
import torch
import numpy as np
from pathlib import Path
from typing import Dict, List, Tuple, Any


# ── Model path ────────────────────────────────────────────────────────────────
_BASE = Path(__file__).resolve().parent.parent.parent / "models" / "phishing_model"


# ── Lazy-loaded model state ───────────────────────────────────────────────────
_tokenizer = None
_model = None
_model_ok = False
_device = "cuda" if torch.cuda.is_available() else "cpu"


def _load_model() -> bool:
    global _tokenizer, _model, _model_ok
    if _model_ok:
        return True
    try:
        from transformers import (
            DistilBertTokenizerFast,
            DistilBertForSequenceClassification,
        )

        _tokenizer = DistilBertTokenizerFast.from_pretrained(str(_BASE))
        _model = DistilBertForSequenceClassification.from_pretrained(str(_BASE))
        _model.to(_device)
        _model.eval()
        _model_ok = True
        print(f"[phishing_detector] Model loaded on {_device} ✅")
        return True
    except Exception as e:
        print(
            f"[phishing_detector] Model load failed — using heuristic fallback. Reason: {e}"
        )
        _model_ok = False
        return False


def _ml_infer(text: str) -> Tuple[float, float]:
    """
    Run DistilBERT inference on text.
    Returns (risk_score_0_100, confidence_0_100).
    Raises on failure so caller can fall back.
    """
    inputs = _tokenizer(
        text,
        return_tensors="pt",
        truncation=True,
        max_length=512,
        padding=True,
    ).to(_device)

    with torch.no_grad():
        logits = _model(**inputs).logits

    probs = torch.softmax(logits, dim=-1)[0]
    phishing_p = probs[1].item()  # index 1 = PHISHING
    safe_p = probs[0].item()  # index 0 = SAFE

    risk_score = round(phishing_p * 100, 1)
    confidence = round(abs(phishing_p - safe_p) * 100, 1)
    return risk_score, confidence


# ── Keyword constants (used by heuristic + explainability) ────────────────────

URGENCY_KEYWORDS = [
    "urgent",
    "immediately",
    "asap",
    "act now",
    "don't delay",
    "time sensitive",
    "limited time",
    "expires",
    "deadline",
    "last chance",
    "final notice",
    "action required",
    "response required",
    "immediate action",
    "within 24 hours",
    "within 48 hours",
    "respond now",
    "critical update",
]

FINANCIAL_KEYWORDS = [
    "bank account",
    "credit card",
    "debit card",
    "wire transfer",
    "bitcoin",
    "cryptocurrency",
    "paypal",
    "invoice",
    "billing",
    "charges",
    "refund",
    "reward",
    "prize",
    "lottery",
    "inheritance",
    "million dollars",
    "unclaimed funds",
    "cash prize",
    "gift card",
    "amazon gift",
    "payment required",
]

THREAT_KEYWORDS = [
    "suspended",
    "blocked",
    "banned",
    "terminated",
    "deleted",
    "deactivated",
    "locked",
    "unauthorized access",
    "breach",
    "compromised",
    "hacked",
    "security alert",
    "fraud detected",
    "suspicious activity",
    "verify identity",
    "account will be",
    "legal action",
    "report to authorities",
    "law enforcement",
]

PHISHING_PHRASES = [
    "click here",
    "click the link",
    "verify your account",
    "confirm your identity",
    "update your information",
    "login to your account",
    "sign in here",
    "enter your password",
    "provide your details",
    "complete verification",
    "dear customer",
    "dear user",
    "dear account holder",
    "dear valued",
    "your account has been",
    "unusual sign-in activity",
    "we have detected",
    "kindly provide",
    "we need you to",
]

# ── NEW: SMS / WhatsApp smishing phrases ──────────────────────────────────────
SMS_PHISHING_PHRASES = [
    "your otp",
    "share your otp",
    "do not share otp",
    "otp is",
    "kyc expired",
    "kyc pending",
    "complete kyc",
    "update kyc",
    "you have won",
    "won a prize",
    "claim your reward",
    "free recharge",
    "lucky winner",
    "selected for",
    "delivery failed",
    "parcel held",
    "reschedule delivery",
    "click to track",
    "tap to verify",
    "re-confirm",
    "reconfirm your",
    "message from bank",
]

SUSPICIOUS_DOMAINS = [
    "bit.ly",
    "tinyurl",
    "goo.gl",
    "ow.ly",
    ".tk",
    ".ml",
    ".ga",
    ".cf",
    ".gq",
]

# Patterns that indicate a legitimate transaction notification (not phishing)
# Real alerts inform — they don't demand action, contain no links, no urgency
LEGITIMATE_ALERT_SIGNALS = [
    r"debited by",
    r"credited by",
    r"available bal(?:ance)?",
    r"account number\s+[\*\d]+",
    r"outward fund transfer",
    r"transaction.*alert",
    r"please do not reply",
    r"unmonitored",
    r"disclaims responsibility",
    r"customercare@",
    r"customer care\s+\d",
]

# Patterns that indicate a legitimate marketing/newsletter email
LEGITIMATE_MARKETING_SIGNALS = [
    r"download the app",
    r"download on the",
    r"google play",
    r"apple store",
    r"app store",
    r"stay (ent|conn)ertained",
    r"watch now",
    r"stream(ing)? now",
    r"subscribe to",
    r"unsubscribe",
    r"manage preferences",
    r"email preferences",
    r"update your preferences",
    r"view in browser",
    r"view this email online",
    r"powered by",
    r"sent by",
    r"mailing address",
    r"no-reply@",
    r"noreply@",
    r"do not reply",
    r"this is an automated",
    r"newsletter",
]

# Phishing demands action — these override legitimate alert signals
PHISHING_DEMAND_PATTERNS = [
    r"click\s+(here|the\s+link)",
    r"verify\s+your\s+(account|identity|details)",
    r"login\s+to\s+your\s+account",
    r"sign\s+in\s+here",
    r"enter\s+your\s+(password|details|otp)",
    r"update\s+your\s+(information|password|details)",
    r"complete\s+verification",
    r"action\s+required",
    r"respond\s+(now|immediately)",
    r"within\s+(24|48)\s+hours",
    r"suspended",
    r"blocked",
    r"deactivated",
    r"will be\s+(closed|terminated|deleted)",
    r"unauthorized\s+access",
    r"fraud\s+detected",
]


# ── Public API — signatures unchanged from tools.py ───────────────────────────


def extract_phishing_features(text: str) -> Dict[str, Any]:
    """
    Extract keyword features + run ML inference if model is available.
    Stores ml_score and ml_confidence in the dict for use by compute_phishing_risk().
    sms_phrase_score added — checked in both get_phishing_signals() and get_phishing_highlights().
    """
    text_lower = text.lower()

    features: Dict[str, Any] = {
        "urgency_score": min(
            sum(1 for k in URGENCY_KEYWORDS if k in text_lower) * 15, 45
        ),
        "financial_score": min(
            sum(1 for k in FINANCIAL_KEYWORDS if k in text_lower) * 10, 35
        ),
        "threat_score": min(
            sum(1 for k in THREAT_KEYWORDS if k in text_lower) * 15, 45
        ),
        "phrase_score": min(
            sum(1 for p in PHISHING_PHRASES if p in text_lower) * 8, 30
        ),
        # NEW: SMS smishing phrase score
        "sms_phrase_score": min(
            sum(1 for p in SMS_PHISHING_PHRASES if p in text_lower) * 10, 35
        ),
        "url_density_score": min(len(re.findall(r"https?://", text_lower)) * 5, 20),
        "suspicious_url_score": min(
            sum(1 for d in SUSPICIOUS_DOMAINS if d in text_lower) * 15, 30
        ),
        "exclamation_score": min(text.count("!") * 2, 10),
        "caps_score": min(
            int(sum(1 for c in text if c.isupper()) / max(len(text), 1) * 60), 20
        ),
        # ML fields — populated below if model is available
        "ml_score": -1.0,
        "ml_confidence": -1.0,
    }

    if _load_model():
        try:
            ml_score, ml_conf = _ml_infer(text)
            features["ml_score"] = ml_score
            features["ml_confidence"] = ml_conf
        except Exception as e:
            print(
                f"[phishing_detector] Inference failed — using heuristic. Reason: {e}"
            )

    legit_hits = sum(1 for p in LEGITIMATE_ALERT_SIGNALS if re.search(p, text_lower))
    marketing_hits = sum(
        1 for p in LEGITIMATE_MARKETING_SIGNALS if re.search(p, text_lower)
    )
    demand_hits = sum(1 for p in PHISHING_DEMAND_PATTERNS if re.search(p, text_lower))
    features["legitimate_alert_score"] = legit_hits * 20
    features["legitimate_marketing_score"] = marketing_hits * 20
    features["phishing_demand_score"] = demand_hits * 25

    return features


def compute_phishing_risk(features: Dict[str, Any]) -> Tuple[float, List[Dict]]:
    """
    Primary: use ML score (DistilBERT probability × 100).
    Fallback: keyword score sum.
    Always returns keyword-based feature_weights for explainability.
    sms_phrase_score included in keyword attributions and heuristic fallback.
    """
    keyword_keys = [
        "urgency_score",
        "financial_score",
        "threat_score",
        "phrase_score",
        "sms_phrase_score",
        "url_density_score",
        "suspicious_url_score",
        "exclamation_score",
        "caps_score",
    ]

    attributions = [
        {
            "feature": k.replace("_score", "").replace("_", " ").title(),
            "weight": features.get(k, 0),
        }
        for k in keyword_keys
        if features.get(k, 0) > 0
    ]
    attributions.sort(key=lambda x: x["weight"], reverse=True)
    total = sum(a["weight"] for a in attributions) or 1.0
    for a in attributions:
        a["weight"] = round(a["weight"] / total * 100, 1)

    ml_score = features.get("ml_score", -1.0)
    legit_score = features.get("legitimate_alert_score", 0)
    marketing_score = features.get("legitimate_marketing_score", 0)
    demand_score = features.get("phishing_demand_score", 0)

    if ml_score >= 0:
        keyword_raw = min(sum(features.get(k, 0) for k in keyword_keys), 100)
        if keyword_raw > 60:
            final_score = round(min(0.75 * ml_score + 0.25 * keyword_raw, 100), 1)
        elif keyword_raw < 15 and ml_score > 60:
            final_score = round(min(ml_score * 0.45 + keyword_raw * 0.55, 100), 1)
        else:
            final_score = round(min(0.85 * ml_score + 0.15 * keyword_raw, 100), 1)

        # Legitimate transaction alert override: if content matches bank alert
        # patterns and has NO phishing demand actions, cap the score
        if legit_score >= 40 and demand_score == 0:
            final_score = round(min(final_score * 0.35, 35), 1)
        elif legit_score >= 20 and demand_score == 0:
            final_score = round(min(final_score * 0.55, 45), 1)

        # Legitimate marketing/newsletter override: if content matches marketing
        # patterns (app store links, unsubscribe, no-reply) and has NO phishing
        # demand actions, cap the score
        if marketing_score >= 40 and demand_score == 0:
            final_score = round(min(final_score * 0.30, 30), 1)
        elif marketing_score >= 20 and demand_score == 0:
            final_score = round(min(final_score * 0.50, 40), 1)

        return final_score, attributions[:6]

    # Heuristic fallback
    heuristic_score = min(sum(features.get(k, 0) for k in keyword_keys), 100)
    return heuristic_score, attributions[:6]


def get_phishing_signals(features: Dict[str, Any]) -> List[str]:
    signals = []
    ml_score = features.get("ml_score", -1.0)

    # ML signals first (highest priority)
    if ml_score >= 0:
        if ml_score >= 75:
            signals.append(
                f"DistilBERT model flagged as PHISHING (confidence: {features.get('ml_confidence', 0):.1f}%)"
            )
        elif ml_score >= 50:
            signals.append(
                f"DistilBERT model flagged as likely phishing (score: {ml_score:.1f})"
            )

    # Keyword signals
    if features.get("urgency_score", 0) > 10:
        signals.append("High-urgency language detected")
    if features.get("financial_score", 0) > 10:
        signals.append("Financial request patterns detected")
    if features.get("threat_score", 0) > 10:
        signals.append("Account suspension/threat language found")
    if features.get("phrase_score", 0) > 8:
        signals.append("Classic phishing phrases present")
    if features.get("sms_phrase_score", 0) > 10:  # NEW
        signals.append("SMS/WhatsApp smishing phrases detected")
    if features.get("suspicious_url_score", 0) > 0:
        signals.append("Shortened or suspicious URLs detected")
    if features.get("caps_score", 0) > 10:
        signals.append("Abnormal capitalization pattern")

    return signals


def get_phishing_highlights(text: str) -> List[str]:
    text_lower = text.lower()
    found = [
        kw
        for kw in URGENCY_KEYWORDS
        + THREAT_KEYWORDS
        + PHISHING_PHRASES
        + SMS_PHISHING_PHRASES  # NEW
        if kw in text_lower
    ]
    return list(set(found))[:10]


def compute_confidence(signals: List[str], risk_score: float) -> float:
    ml_conf = None
    for s in signals:
        if "confidence:" in s:
            try:
                ml_conf = float(s.split("confidence:")[1].replace("%)", "").strip())
            except Exception:
                pass
    if ml_conf is not None:
        return min(ml_conf + len(signals) * 3, 95.0)
    return min(50.0 + len(signals) * 8 + risk_score * 0.1, 95.0)
