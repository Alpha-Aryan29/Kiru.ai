import re
from typing import Dict, Any, List, Tuple

BRAND_DATABASE = {
    "paypal": ["paypal.com"],
    "google": ["google.com", "accounts.google.com", "gmail.com"],
    "apple": ["apple.com", "icloud.com"],
    "amazon": ["amazon.com", "amazon.in", "amazon.co.uk"],
    "microsoft": [
        "microsoft.com",
        "outlook.com",
        "live.com",
        "hotmail.com",
        "office.com",
    ],
    "netflix": ["netflix.com"],
    "facebook": ["facebook.com", "fb.com"],
    "instagram": ["instagram.com"],
    "twitter": ["twitter.com", "x.com"],
    "linkedin": ["linkedin.com"],
    "dropbox": ["dropbox.com"],
    "uber": ["uber.com"],
    "spotify": ["spotify.com"],
    "whatsapp": ["whatsapp.com"],
    "zoom": ["zoom.us"],
    "slack": ["slack.com"],
    "github": ["github.com"],
    "adobe": ["adobe.com"],
    "chase": ["chase.com"],
    "wellsfargo": ["wellsfargo.com"],
    "bankofamerica": ["bankofamerica.com"],
    "citibank": ["citi.com", "citibank.com"],
    "hsbc": ["hsbc.com"],
    "barclays": ["barclays.com"],
    "hdfc": ["hdfcbank.com"],
    "icici": ["icicibank.com"],
    "sbi": ["sbi.co.in", "onlinesbi.com"],
    "axis": ["axisbank.com"],
    "kotak": ["kotak.com", "kotakbank.com"],
    "dhl": ["dhl.com"],
    "fedex": ["fedex.com"],
    "ups": ["ups.com"],
    "usps": ["usps.com"],
    "irs": ["irs.gov"],
    "ebay": ["ebay.com"],
    "steam": ["steampowered.com", "steamcommunity.com"],
    "discord": ["discord.com", "discord.gg"],
    "reddit": ["reddit.com"],
    "yahoo": ["yahoo.com"],
    "norton": ["norton.com"],
    "mcafee": ["mcafee.com"],
    "coinbase": ["coinbase.com"],
    "binance": ["binance.com"],
    "paytm": ["paytm.com"],
    "flipkart": ["flipkart.com"],
    "irctc": ["irctc.co.in"],
    "phonepe": ["phonepe.com"],
}

LOOKALIKE_MAP = {
    "a": ["@", "4"],
    "e": ["3"],
    "i": ["1", "l", "!", "|"],
    "l": ["1", "i", "|"],
    "o": ["0"],
    "s": ["5", "$"],
    "g": ["9"],
    "b": ["6"],
}

FREE_EMAIL_PROVIDERS = {
    "gmail.com",
    "yahoo.com",
    "hotmail.com",
    "outlook.com",
    "protonmail.com",
    "mail.com",
    "aol.com",
    "icloud.com",
    "yandex.com",
    "rediffmail.com",
}


def _normalize(text: str) -> str:
    reverse_map = {v: k for k, variants in LOOKALIKE_MAP.items() for v in variants}
    return "".join(reverse_map.get(c, c) for c in text.lower())


def _extract_domains_from_text(text: str) -> List[str]:
    email_domains = re.findall(r"@([\w.\-]+)", text)
    url_domains = re.findall(r"https?://(?:www\.)?([\w.\-]+)", text)
    from_domains = re.findall(r"[Ff]rom:\s*.*?@([\w.\-]+)", text)
    return list(set(email_domains + url_domains + from_domains))


def _get_brand_mentions(text: str) -> List[str]:
    # Use plain lowercase — _normalize() corrupts brand names
    # (e.g. 'l' → 'i' maps "paypal" → "paypai")
    # Homograph detection is handled separately in _check_homograph()
    t = text.lower()
    return [brand for brand in BRAND_DATABASE if brand in t]


def _check_domain_spoofing(
    domain: str, official_domains: List[str]
) -> Tuple[bool, str]:
    d = domain.lower()
    for od in official_domains:
        if d == od or d.endswith("." + od):
            return False, ""
    for od in official_domains:
        base = od.split(".")[0]
        if base in d:
            return True, f"'{domain}' impersonates '{od}'"
    return False, ""


def _check_homograph(domain: str, brand: str) -> Tuple[bool, str]:
    norm = _normalize(domain)
    if brand in norm and brand not in domain.lower():
        return True, f"Lookalike characters in '{domain}' mimicking '{brand}'"
    return False, ""


def detect_brand_impersonation(text: str) -> Dict[str, Any]:
    brands_mentioned = _get_brand_mentions(text)
    domains_found = _extract_domains_from_text(text)

    score = 0.0
    attributions: List[Dict] = []
    signals: List[str] = []
    highlights: List[str] = []
    spoofed_domains: List[str] = []

    if not brands_mentioned:
        return {
            "risk_score": 0.0,
            "confidence": 40.0,
            "verdict": "SAFE",
            "threat_type": "Brand Impersonation",
            "signals": [],
            "feature_weights": [],
            "highlighted_segments": [],
            "brands_detected": [],
            "spoofed_domains": [],
        }

    # Brand mentions alone are NOT suspicious — legitimate emails reference brands
    # (social media links, app store badges, partner logos, etc.)
    # Only score when there's actual spoofing evidence.
    for domain in domains_found:
        for brand, official_domains in BRAND_DATABASE.items():
            if brand not in brands_mentioned:
                continue
            is_spoof, spoof_reason = _check_domain_spoofing(domain, official_domains)
            if is_spoof:
                score += 35
                attributions.append({"feature": "Domain Spoofing", "weight": 35})
                signals.append(spoof_reason)
                highlights.append(domain)
                spoofed_domains.append(domain)
                continue
            is_homo, homo_reason = _check_homograph(domain, brand)
            if is_homo:
                score += 30
                attributions.append({"feature": "Homograph Attack", "weight": 30})
                signals.append(homo_reason)
                highlights.append(domain)
                spoofed_domains.append(domain)

    for display_name, sender_domain in re.findall(
        r'"?([^"<]+)"?\s*<[^>]+@([\w.\-]+)>', text
    ):
        disp = display_name.lower().strip()
        for brand, official_domains in BRAND_DATABASE.items():
            if brand in disp:
                is_legit = any(
                    sender_domain.lower() == od
                    or sender_domain.lower().endswith("." + od)
                    for od in official_domains
                )
                if not is_legit:
                    score += 25
                    attributions.append(
                        {"feature": "Display Name Spoofing", "weight": 25}
                    )
                    signals.append(
                        f'Display name "{display_name.strip()}" does not match sender domain "{sender_domain}"'
                    )
                    highlights.append(f"{display_name.strip()} <{sender_domain}>")

    # ── NEW: Compound boost ───────────────────────────────────────────────────
    # When 2+ distinct spoofing techniques fire for the same brand, this is a
    # confirmed coordinated attack — not an accidental false positive.
    # Homograph + display name spoof together = definitive HIGH signal.
    active_spoof_techniques = {a["feature"] for a in attributions} & {
        "Domain Spoofing",
        "Homograph Attack",
        "Display Name Spoofing",
    }
    if len(active_spoof_techniques) >= 2:
        compound_boost = 15
        score += compound_boost
        attributions.append(
            {"feature": "Multi-Technique Brand Spoof", "weight": compound_boost}
        )
        signals.append(
            f"Multiple spoofing techniques used in combination: "
            f"{', '.join(sorted(active_spoof_techniques))} — confirms coordinated impersonation"
        )
    # ─────────────────────────────────────────────────────────────────────────

    final_score = min(score, 100)
    total_w = sum(a["weight"] for a in attributions)
    seen: Dict[str, float] = {}
    deduped: List[Dict] = []
    if total_w > 0:
        for a in attributions:
            if a["feature"] not in seen:
                seen[a["feature"]] = a["weight"]
                deduped.append(
                    {
                        "feature": a["feature"],
                        "weight": round(a["weight"] / total_w * 100, 1),
                    }
                )
        deduped.sort(key=lambda x: x["weight"], reverse=True)

    confidence = min(50.0 + len(signals) * 10 + final_score * 0.15, 95.0)
    verdict = (
        "HIGH"
        if final_score >= 75
        else "MEDIUM"
        if final_score >= 50
        else "LOW"
        if final_score >= 25
        else "SAFE"
    )

    return {
        "risk_score": round(final_score, 1),
        "confidence": round(confidence, 1),
        "verdict": verdict,
        "threat_type": "Brand Impersonation",
        "signals": list(dict.fromkeys(signals))[:6],
        "feature_weights": deduped[:6],
        "highlighted_segments": list(dict.fromkeys(highlights))[:8],
        "brands_detected": brands_mentioned,
        "spoofed_domains": list(set(spoofed_domains)),
    }
