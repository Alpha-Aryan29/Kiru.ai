import re
from typing import Dict, Any, List, Tuple

SMS_URGENCY_PATTERNS = [
    r'\bact now\b', r'\blast chance\b', r'\burgently?\b', r'\bimmediately\b',
    r'\btoday only\b', r'\bexpires?\s+in\s+\d+\s+(hour|min|day)s?\b',
    r'\bwithin\s+\d+\s+(hour|min)s?\b',
    r'\b(your account|your card)\s+(will be|has been)\s+(suspend|block|lock)\w*',
]

SMS_OTP_PATTERNS = [
    r'\b(share|send|provide|give|enter|type|forward)\b.{0,40}\b(otp|pin|code|password)\b',
    r'\bnever\s+share\s+(your\s+)?(otp|pin)\b',
    r'\bdo\s+not\s+share\b.{0,20}\b(otp|pin|password)\b',
]

SMS_PRIZE_PATTERNS = [
    r'\b(congratulations|congrats)\b',
    r'\byou.{0,5}(have won|won a)\b',
    r'\blottery\b', r'\blucky\s+(winner|draw|number)\b',
    r'\bselected\b.{0,30}\b(prize|reward|winner)\b',
    r'\bfree\b.{0,15}\b(iphone|samsung|laptop|gift|voucher|recharge)\b',
    r'\bclaim\b.{0,20}\b(prize|reward|gift|cash)\b',
]

SMS_DELIVERY_PATTERNS = [
    r'\b(package|parcel|order|shipment)\b.{0,40}\b(held|failed|awaiting|detained|missed)\b',
    r'\bdelivery\s+(failed|attempt|pending)\b',
    r'\btrack(ing)?\b.{0,20}\b(here|link|click|tap)\b',
    r'\bcustoms?\s+fee\b',
    r'\bcourier\b.{0,30}\b(click|link|tap)\b',
]

SMS_FINANCIAL_PATTERNS = [
    r'\bRs\.?\s*[\d,]+\b', r'\bINR\s*[\d,]+\b',
    r'\bkyc\b.{0,30}\b(update|expired?|pending|complete|verify)\b',
    r'\b(cashback|cash\s+prize|cash\s+reward)\b',
    r'\bgift\s+card\b',
    r'\b(refund|credit).{0,20}\baccount\b',
    r'\btransfer\b.{0,20}\bamount\b',
]

SMS_THREAT_PATTERNS = [
    r'\b(unauthorized|suspicious)\s+(access|transaction|login|activity)\b',
    r'\baccount\s+(suspend|block|close|restrict|deactivat)\w*',
    r'\bverif\w+\b.{0,20}\b(link|click|tap|follow)\b',
    r'\bsecurity\s+(alert|warning|notice|breach)\b',
]

SMISHING_SHORT_URL_RE = re.compile(
    r'https?://(bit\.ly|tinyurl\.com|t\.co|goo\.gl|ow\.ly|is\.gd|'
    r'buff\.ly|short\.link|cutt\.ly|rb\.gy|shorturl\.at|tiny\.cc)/\S+',
    re.IGNORECASE,
)

SENDER_PREFIXES = [
    "SBI", "HDFC", "ICICI", "AXIS", "PNB", "KOTAK", "YESBANK",
    "PAYTM", "GPAY", "PHONEPE", "AMAZON", "FLIPKART", "MYNTRA",
    "IRCTC", "UIDAI", "INCOMETAX", "EPFO", "TRAI",
    "GOVT", "GOV", "INDIAPOST", "DHL", "FEDEX",
]


def _count_matches(text: str, patterns: List[str]) -> int:
    return sum(1 for p in patterns if re.search(p, text, re.IGNORECASE))


def _check_sender_spoof(text: str) -> Tuple[bool, str]:
    first = text.strip().split('\n')[0].upper().replace(" ", "")
    for prefix in SENDER_PREFIXES:
        if first.startswith(prefix) or f"[{prefix}]" in first or f"({prefix})" in first:
            return True, prefix
    return False, ""


def _char_substituted_domains(text: str) -> List[str]:
    hits = []
    for url in re.findall(r'https?://[\w.\-/?=&]+', text):
        m = re.search(r'https?://(?:www\.)?([\w.\-]+)', url)
        if m:
            domain     = m.group(1).lower()
            normalised = domain.translate(str.maketrans('01349', 'oieas'))
            if re.search(r'\d', domain) and normalised != domain:
                hits.append(domain)
    return hits


def analyze_sms(text: str) -> Dict[str, Any]:
    """
    Analyse an SMS/WhatsApp message for smishing indicators.
    Returns consistent structure: risk_score, confidence, verdict, threat_type,
    signals, feature_weights, highlighted_segments.
    """
    score        = 0.0
    attributions: List[Dict] = []
    signals:      List[str]  = []
    highlights:   List[str]  = []

    # 1 — Shortened URLs
    short_urls = SMISHING_SHORT_URL_RE.findall(text)
    if short_urls:
        s = min(len(short_urls) * 20, 35)
        score += s
        attributions.append({"feature": "Shortened URL in SMS", "weight": s})
        signals.append(
            f"Shortened URL detected — primary smishing delivery vector ({len(short_urls)} found)"
        )
        highlights.extend(short_urls if isinstance(short_urls[0], str) else [m[0] for m in short_urls])

    # 2 — OTP harvesting
    if _count_matches(text, SMS_OTP_PATTERNS):
        score += 35
        attributions.append({"feature": "OTP Harvesting Attempt", "weight": 35})
        signals.append("OTP/PIN solicitation detected — legitimate banks never ask for OTP via SMS")
        highlights.extend(re.findall(r'\b(otp|pin|passcode)\b', text, re.IGNORECASE))

    # 3 — Prize / lottery
    prize_hits = _count_matches(text, SMS_PRIZE_PATTERNS)
    if prize_hits:
        s = min(prize_hits * 15, 30)
        score += s
        attributions.append({"feature": "Prize / Lottery Scam", "weight": s})
        signals.append("Prize or lottery scam language detected")
        highlights.extend(
            re.findall(r'\b(won|prize|lottery|lucky|congratulations|claim)\b', text, re.IGNORECASE)
        )

    # 4 — Fake delivery
    delivery_hits = _count_matches(text, SMS_DELIVERY_PATTERNS)
    if delivery_hits:
        s = min(delivery_hits * 12, 25)
        score += s
        attributions.append({"feature": "Fake Delivery Notification", "weight": s})
        signals.append("Fake parcel/delivery notification — classic smishing lure")

    # 5 — Financial / KYC fraud
    fin_hits = _count_matches(text, SMS_FINANCIAL_PATTERNS)
    if fin_hits:
        s = min(fin_hits * 8, 20)
        score += s
        attributions.append({"feature": "Financial Lure / KYC Fraud", "weight": s})
        signals.append("Financial request or KYC-related language detected")

    # 6 — Urgency
    urgency_hits = _count_matches(text, SMS_URGENCY_PATTERNS)
    if urgency_hits:
        s = min(urgency_hits * 10, 25)
        score += s
        attributions.append({"feature": "Urgency Manipulation", "weight": s})
        signals.append(f"High-urgency language detected ({urgency_hits} pattern(s))")

    # 7 — Account threat language
    threat_hits = _count_matches(text, SMS_THREAT_PATTERNS)
    if threat_hits:
        s = min(threat_hits * 10, 25)
        score += s
        attributions.append({"feature": "Account Threat Language", "weight": s})
        signals.append("Account suspension/security threat language used to induce panic")

    # 8 — Sender ID spoofing
    is_spoofed, spoofed_brand = _check_sender_spoof(text)
    if is_spoofed:
        score += 15
        attributions.append({"feature": "Sender ID Spoofing", "weight": 15})
        signals.append(f"Message impersonates sender ID '{spoofed_brand}' — trivially fakeable")
        highlights.append(spoofed_brand)

    # 9 — Character substitution in domains
    substituted = _char_substituted_domains(text)
    if substituted:
        score += 20
        attributions.append({"feature": "Character Substitution in URL", "weight": 20})
        signals.append(f"Digit-for-letter substitution in domain(s): {', '.join(substituted)}")
        highlights.extend(substituted)

    final_score = min(score, 100)
    total_w = sum(a["weight"] for a in attributions)
    if total_w > 0:
        for a in attributions:
            a["weight"] = round(a["weight"] / total_w * 100, 1)
        attributions.sort(key=lambda x: x["weight"], reverse=True)

    confidence = min(50.0 + len(signals) * 9 + final_score * 0.1, 95.0)
    verdict = (
        "HIGH"   if final_score >= 75 else
        "MEDIUM" if final_score >= 50 else
        "LOW"    if final_score >= 25 else "SAFE"
    )

    return {
        "risk_score":           round(final_score, 1),
        "confidence":           round(confidence, 1),
        "verdict":              verdict,
        "threat_type":          "Smishing / SMS Phishing",
        "signals":              list(dict.fromkeys(signals))[:6],
        "feature_weights":      attributions[:6],
        "highlighted_segments": list(dict.fromkeys(highlights))[:8],
    }