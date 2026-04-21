import re
from typing import Dict, Any, List, Tuple


def _header_value(headers: str, key: str) -> str:
    match = re.search(rf'^{re.escape(key)}\s*:\s*(.+)$', headers, re.IGNORECASE | re.MULTILINE)
    return match.group(1).strip() if match else ""


def _check_spf(headers: str) -> Tuple[float, str]:
    spf_line  = _header_value(headers, "Received-SPF")
    auth_line = _header_value(headers, "Authentication-Results")
    if re.search(r'\bfail\b', spf_line, re.IGNORECASE):
        return 25.0, "SPF: FAIL — sender not authorised by domain SPF record"
    if re.search(r'spf=fail', auth_line, re.IGNORECASE):
        return 25.0, "SPF authentication failed in Authentication-Results"
    if re.search(r'spf=softfail', auth_line, re.IGNORECASE):
        return 12.0, "SPF: SOFTFAIL — domain policy discourages but does not prohibit sender"
    if re.search(r'spf=none', auth_line, re.IGNORECASE):
        return 8.0, "SPF: NONE — no SPF record published for sender domain"
    return 0.0, ""


def _check_dkim(headers: str) -> Tuple[float, str]:
    auth_line = _header_value(headers, "Authentication-Results")
    dkim_sig  = _header_value(headers, "DKIM-Signature")
    if re.search(r'dkim=fail', auth_line, re.IGNORECASE):
        return 25.0, "DKIM: FAIL — digital signature verification failed (message may be tampered)"
    if not dkim_sig and not re.search(r'dkim=', auth_line, re.IGNORECASE):
        return 15.0, "DKIM: MISSING — no digital signature present in headers"
    if re.search(r'dkim=none', auth_line, re.IGNORECASE):
        return 10.0, "DKIM: NONE — no DKIM signature found"
    return 0.0, ""


def _check_dmarc(headers: str) -> Tuple[float, str]:
    auth_line = _header_value(headers, "Authentication-Results")
    if re.search(r'dmarc=fail', auth_line, re.IGNORECASE):
        return 25.0, "DMARC: FAIL — email failed domain alignment policy"
    if re.search(r'dmarc=none', auth_line, re.IGNORECASE):
        return 8.0, "DMARC: NONE — domain has no DMARC policy configured"
    return 0.0, ""


def _check_reply_to_mismatch(headers: str) -> Tuple[float, str]:
    from_h   = _header_value(headers, "From")
    reply_to = _header_value(headers, "Reply-To")
    if not reply_to:
        return 0.0, ""
    from_m  = re.search(r'@([\w.\-]+)', from_h)
    reply_m = re.search(r'@([\w.\-]+)', reply_to)
    if from_m and reply_m and from_m.group(1).lower() != reply_m.group(1).lower():
        return 20.0, (
            f"Reply-To mismatch: From domain '{from_m.group(1)}' "
            f"!= Reply-To domain '{reply_m.group(1)}'"
        )
    return 0.0, ""


FREE_PROVIDERS = {
    "gmail.com", "yahoo.com", "hotmail.com", "outlook.com",
    "protonmail.com", "mail.com", "aol.com", "icloud.com",
    "yandex.com", "rediffmail.com",
}

DISPLAY_BRAND_KEYWORDS = [
    "paypal", "google", "apple", "amazon", "microsoft", "netflix",
    "facebook", "instagram", "bank", "support", "security", "alert",
    "team", "noreply", "service", "account", "verify", "admin",
]


def _check_display_name_spoof(headers: str) -> Tuple[float, str]:
    from_h = _header_value(headers, "From")
    m = re.match(r'"?([^"<]+)"?\s*<([^>]+)>', from_h)
    if not m:
        return 0.0, ""
    display  = m.group(1).lower().strip()
    email    = m.group(2).lower()
    domain_m = re.search(r'@([\w.\-]+)', email)
    if not domain_m:
        return 0.0, ""
    domain = domain_m.group(1)
    for kw in DISPLAY_BRAND_KEYWORDS:
        if kw in display:
            if domain in FREE_PROVIDERS or kw not in domain:
                return 20.0, (
                    f"Display name spoofing: '{m.group(1).strip()}' "
                    f"sent from non-official domain '{domain}'"
                )
    return 0.0, ""


def _check_received_chain(headers: str) -> Tuple[float, str]:
    received = re.findall(
        r'^Received:\s*(.+?)(?=^Received:|^[A-Z]|\Z)',
        headers, re.MULTILINE | re.DOTALL,
    )
    if not received:
        return 0.0, ""
    ip_only = sum(
        1 for r in received
        if re.search(r'from\s+\d{1,3}(\.\d{1,3}){3}', r)
        and not re.search(r'from\s+[\w.\-]+\s', r)
    )
    if ip_only:
        return 10.0, f"Received chain: {ip_only} IP-only hop(s) with no hostname — suspicious routing"
    return 0.0, ""


SUSPICIOUS_MAILERS = [
    "phpmailer", "sendblaster", "massmailer", "bulkmail", "emailsender",
]


def _check_suspicious_mailer(headers: str) -> Tuple[float, str]:
    mailer = _header_value(headers, "X-Mailer")
    if mailer:
        for s in SUSPICIOUS_MAILERS:
            if s in mailer.lower():
                return 12.0, f"Suspicious mail client detected: '{mailer}'"
    return 0.0, ""


def analyze_email_headers(raw_headers: str) -> Dict[str, Any]:
    """
    Parse raw email headers and score authentication failures + spoofing signals.
    Consistent return structure: risk_score, confidence, verdict, threat_type,
    signals, feature_weights, highlighted_segments.
    """
    checks = [
        ("SPF Authentication",    _check_spf(raw_headers)),
        ("DKIM Signature",        _check_dkim(raw_headers)),
        ("DMARC Policy",          _check_dmarc(raw_headers)),
        ("Reply-To Mismatch",     _check_reply_to_mismatch(raw_headers)),
        ("Display Name Spoofing", _check_display_name_spoof(raw_headers)),
        ("Received Chain",        _check_received_chain(raw_headers)),
        ("Suspicious Mailer",     _check_suspicious_mailer(raw_headers)),
    ]

    total_score  = 0.0
    attributions: List[Dict] = []
    signals:      List[str]  = []
    highlights:   List[str]  = []

    for label, (score, signal) in checks:
        if score > 0 and signal:
            total_score += score
            attributions.append({"feature": label, "weight": score})
            signals.append(signal)
            highlights.extend(re.findall(r"'([^']+)'", signal))

    final_score = min(total_score, 100)
    total_w = sum(a["weight"] for a in attributions)
    if total_w > 0:
        for a in attributions:
            a["weight"] = round(a["weight"] / total_w * 100, 1)
        attributions.sort(key=lambda x: x["weight"], reverse=True)

    confidence = min(55.0 + len(signals) * 8, 93.0) if signals else 40.0
    verdict = (
        "HIGH"   if final_score >= 75 else
        "MEDIUM" if final_score >= 50 else
        "LOW"    if final_score >= 25 else "SAFE"
    )

    return {
        "risk_score":           round(final_score, 1),
        "confidence":           round(confidence, 1),
        "verdict":              verdict,
        "threat_type":          "Email Header Anomaly",
        "signals":              signals[:6],
        "feature_weights":      attributions[:6],
        "highlighted_segments": list(dict.fromkeys(highlights))[:8],
    }