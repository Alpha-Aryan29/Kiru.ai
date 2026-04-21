"""
Page Content Analyzer
═════════════════════
Analyzes extracted page data from link_expander.expand_url().
Zero LLM calls — reuses existing pure-Python detectors:
  - phishing_detector            → text-level phishing signals on page body
  - brand_impersonation_detector → brand + domain spoof on title/URL/body
  - form structure analysis      → credential harvest detection
  - redirect chain analysis      → evasion detection
  - domain mismatch detection    → cloaking detection
"""

import re
from typing import Dict, Any, List, Tuple

from app.detectors.phishing_detector import (
    extract_phishing_features,
    compute_phishing_risk,
    get_phishing_signals,
    get_phishing_highlights,
)
from app.detectors.brand_impersonation_detector import detect_brand_impersonation
from app.detectors.url_analyzer import _check_typosquat
from app.detectors.url_analyzer import _check_typosquat

_CREDENTIAL_INPUT_KEYWORDS = {
    "password",
    "passwd",
    "pass",
    "pin",
    "otp",
    "cvv",
    "card",
    "cardnumber",
    "account",
    "ssn",
    "dob",
}

_SUSPICIOUS_TITLE_WORDS = {
    "login",
    "log in",
    "sign in",
    "verify",
    "verification",
    "account",
    "secure",
    "update",
    "confirm",
    "suspended",
    "blocked",
    "otp",
    "bank",
    "wallet",
    "alert",
}


def _check_credential_harvest_form(forms: List[Dict]) -> Tuple[float, str]:
    for form in forms:
        inputs = {i.lower().split("[")[0] for i in form.get("inputs", [])}
        hits = inputs & _CREDENTIAL_INPUT_KEYWORDS
        if hits:
            return 40.0, (
                f"Credential harvest form detected — sensitive input fields: "
                f"{', '.join(sorted(hits)[:3])}"
            )
    return 0.0, ""


def _check_redirect_chain(redirect_chain: List[str]) -> Tuple[float, str]:
    if len(redirect_chain) < 2:
        return 0.0, ""

    def _root_domain(url: str) -> str:
        m = re.search(r"https?://(?:www\.)?((?:[\w-]+\.)+[\w]+)", url)
        if not m:
            return url
        parts = m.group(1).rstrip(".").split(".")
        return ".".join(parts[-2:]) if len(parts) >= 2 else m.group(1)

    domains = list(dict.fromkeys(_root_domain(u) for u in redirect_chain))
    if len(domains) > 1:
        return 20.0, (
            f"Multi-domain redirect chain — {len(redirect_chain)} hop(s) "
            f"across {len(domains)} distinct domain(s): {'→'.join(domains[:4])}"
        )
    return 0.0, ""


def _check_domain_mismatch(original_url: str, final_url: str) -> Tuple[float, str]:
    def _root(url: str) -> str:
        m = re.search(r"https?://(?:www\.)?((?:[\w-]+\.)+[\w]+)", url)
        if not m:
            return ""
        parts = m.group(1).rstrip(".").split(".")
        return ".".join(parts[-2:]) if len(parts) >= 2 else m.group(1)

    orig_root = _root(original_url)
    final_root = _root(final_url)
    if orig_root and final_root and orig_root.lower() != final_root.lower():
        return 25.0, (
            f"Landing domain mismatch: link showed '{orig_root}' "
            f"but resolved to '{final_root}'"
        )
    return 0.0, ""


def _check_suspicious_title(title: str) -> Tuple[float, str]:
    if not title:
        return 0.0, ""
    title_lower = title.lower()
    hits = [w for w in _SUSPICIOUS_TITLE_WORDS if w in title_lower]
    if hits:
        return 15.0, f"Suspicious page title indicates phishing lure: '{title}'"
    return 0.0, ""


def analyze_page_content(expand_result: Dict[str, Any]) -> Dict[str, Any]:
    _empty = {
        "risk_score": 0.0,
        "confidence": 0.0,
        "threat_type": "Page Content Analysis",
        "signals": [],
        "feature_weights": [],
        "highlighted_segments": [],
        "page_title": "",
        "redirect_chain": [],
        "final_url": "",
        "scored_by": "page_content_analyzer",
    }

    if expand_result.get("skipped"):
        return {
            **_empty,
            "verdict": "SKIPPED",
            "signals": [expand_result.get("reason", "Analysis skipped")],
        }

    if expand_result.get("error"):
        err = expand_result["error"]
        return {
            **_empty,
            "verdict": "TIMEOUT" if err == "timeout" else "ERROR",
            "signals": [f"Page fetch failed: {err}"],
            "redirect_chain": expand_result.get("redirect_chain", []),
            "final_url": expand_result.get("final_url", ""),
        }

    visible_text = expand_result.get("visible_text", "")
    forms = expand_result.get("forms", [])
    redirect_chain = expand_result.get("redirect_chain", [])
    original_url = expand_result.get("url", "")
    final_url = expand_result.get("final_url", "")
    title = expand_result.get("title", "")

    score = 0.0
    attributions: List[Dict] = []
    signals: List[str] = []
    highlights: List[str] = []

    # Check 1 — Credential harvest form
    s, sig = _check_credential_harvest_form(forms)
    if s:
        score += s
        attributions.append({"feature": "Credential Harvest Form", "weight": s})
        signals.append(sig)

    # Check 2 — Domain mismatch after redirect
    s, sig = _check_domain_mismatch(original_url, final_url)
    if s:
        score += s
        attributions.append({"feature": "Landing Domain Mismatch", "weight": s})
        signals.append(sig)

    # Check 3 — Multi-domain redirect chain
    s, sig = _check_redirect_chain(redirect_chain)
    if s:
        score += s
        attributions.append({"feature": "Multi-Domain Redirect Chain", "weight": s})
        signals.append(sig)

    # Check 3.5 — Typosquatting in source or final URL
    for url_to_check, label in [(original_url, "Source"), (final_url, "Landing")]:
        if url_to_check:
            import tldextract

            ext = tldextract.extract(url_to_check)
            if _check_typosquat(ext.domain):
                score += 35
                attributions.append({"feature": f"{label} URL Typosquat", "weight": 35})
                signals.append(
                    f"{label} domain '{ext.domain}' mimics a known brand via character substitution"
                )

    # Check 4 — Phishing language on page body
    if visible_text and len(visible_text) > 50:
        features = extract_phishing_features(visible_text)
        p_score, _ = compute_phishing_risk(features)
        if p_score >= 20:
            contrib = min(p_score * 0.5, 25)
            score += contrib
            attributions.append(
                {"feature": "Phishing Language on Page", "weight": contrib}
            )
            signals.extend(get_phishing_signals(features)[:2])
            highlights.extend(get_phishing_highlights(visible_text)[:3])

    # Check 5 — Brand impersonation on page
    page_context = f"{title} {final_url} {visible_text[:500]}"
    brand_result = detect_brand_impersonation(page_context)
    if brand_result.get("risk_score", 0) >= 25:
        contrib = min(brand_result["risk_score"] * 0.4, 20)
        score += contrib
        attributions.append(
            {"feature": "Brand Impersonation on Page", "weight": contrib}
        )
        signals.extend(brand_result.get("signals", [])[:2])
        highlights.extend(brand_result.get("highlighted_segments", [])[:3])

    # Check 6 — Suspicious page title
    s, sig = _check_suspicious_title(title)
    if s:
        score += s
        attributions.append({"feature": "Suspicious Page Title", "weight": s})
        signals.append(sig)
        highlights.append(title)

    final_score = min(score, 100)
    total_w = sum(a["weight"] for a in attributions)
    if total_w > 0:
        for a in attributions:
            a["weight"] = round(a["weight"] / total_w * 100, 1)
        attributions.sort(key=lambda x: x["weight"], reverse=True)

    confidence = min(55.0 + len(signals) * 10, 95.0) if signals else 40.0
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
        "threat_type": "Page Content Analysis",
        "signals": list(dict.fromkeys(signals))[:6],
        "feature_weights": attributions[:6],
        "highlighted_segments": list(dict.fromkeys(highlights))[:8],
        "page_title": title,
        "redirect_chain": redirect_chain,
        "final_url": final_url,
        "scored_by": "page_content_analyzer",
    }
