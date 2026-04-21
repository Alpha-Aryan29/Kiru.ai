from typing import Dict, Any, List, Optional

COMPOUND_THREAT_LABELS = {
    # ── Existing labels (preserved exactly) ──────────────────────────────────
    frozenset(["Phishing Email / Message", "Malicious URL"]):
        "Phishing + Malicious URL",
    frozenset(["Phishing Email / Message", "AI-Generated Malicious Content"]):
        "AI-Crafted Phishing Attack",
    frozenset(["Phishing Email / Message", "Prompt Injection Attack"]):
        "Phishing + Prompt Injection",
    frozenset(["Malicious URL", "Prompt Injection Attack"]):
        "Malicious URL + Injection",
    frozenset(["Phishing Email / Message", "Malicious URL", "AI-Generated Malicious Content"]):
        "Multi-Vector AI Phishing Attack",

    # ── New phishing-focused compound labels ──────────────────────────────────
    frozenset(["Phishing Email / Message", "Brand Impersonation"]):
        "Phishing + Brand Impersonation",
    frozenset(["Phishing Email / Message", "Email Header Anomaly"]):
        "Phishing + Header Spoofing",
    frozenset(["Brand Impersonation", "Email Header Anomaly"]):
        "Spoofed Brand Email",
    frozenset(["Phishing Email / Message", "Brand Impersonation", "Email Header Anomaly"]):
        "Full-Spectrum Phishing Attack",
    frozenset(["Phishing Email / Message", "Brand Impersonation", "Malicious URL"]):
        "Brand Phishing + Malicious URL",
    frozenset(["Phishing Email / Message", "Brand Impersonation", "Email Header Anomaly", "Malicious URL"]):
        "Elite Phishing Campaign",
    frozenset(["Smishing / SMS Phishing", "Malicious URL"]):
        "Smishing + Malicious URL",
    frozenset(["Smishing / SMS Phishing", "Brand Impersonation"]):
        "Branded Smishing Attack",
}

# Phishing-primary modules — used for weighted fusion boost
PHISHING_PRIMARY_MODULES = {
    "Phishing Email / Message",
    "Smishing / SMS Phishing",
    "Brand Impersonation",
    "Email Header Anomaly",
}


def _verdict(score: float) -> str:
    if score >= 75:   return "HIGH"
    elif score >= 50: return "MEDIUM"
    elif score >= 25: return "LOW"
    return "SAFE"


def compute_fusion(detector_results: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Takes all detector results from a single scan,
    computes a composite score, identifies compound threats,
    and returns a unified fusion summary.

    compute_fusion() signature UNCHANGED.
    Internal additions vs original:
      - phishing-weighted base: 0.6 * max_overall + 0.4 * max_phishing
      - phishing_amp: 2+ phishing modules >= 40 each adds +3 (cap 9)
      - 8 new compound threat labels
      - subset matching fallback for partial label combinations
    """
    if not detector_results:
        return {
            "fusion_score":          0.0,
            "fusion_verdict":        "SAFE",
            "threats_detected":      [],
            "per_module_scores":     {},
            "is_compound_threat":    False,
            "compound_threat_label": "No Threat Detected",
            "modules_triggered":     0,
        }

    per_module_scores: Dict[str, float] = {}
    threats_detected:  List[str]        = []

    for result in detector_results:
        threat_type = result.get("threat_type", "Unknown")
        risk_score  = float(result.get("risk_score", 0))
        per_module_scores[threat_type] = round(risk_score, 1)
        if risk_score >= 20:
            threats_detected.append(threat_type)

    scores    = [float(r.get("risk_score", 0)) for r in detector_results]
    max_score = max(scores) if scores else 0.0

    # Phishing-weighted base score
    phishing_scores = [
        float(r.get("risk_score", 0)) for r in detector_results
        if r.get("threat_type") in PHISHING_PRIMARY_MODULES
    ]
    phishing_max  = max(phishing_scores) if phishing_scores else 0.0
    weighted_base = (max_score * 0.6 + phishing_max * 0.4) if phishing_max > 0 else max_score

    # Compound boost: each extra module >= 50 adds +4, cap 12
    high_hits      = sum(1 for s in scores if s >= 50)
    compound_boost = min((high_hits - 1) * 4, 12) if high_hits > 1 else 0

    # Phishing amplification: 2+ phishing modules >= 40 adds +3 each, cap 9
    phishing_high = sum(1 for s in phishing_scores if s >= 40)
    phishing_amp  = min(phishing_high * 3, 9) if phishing_high >= 2 else 0

    fusion_score = round(min(weighted_base + compound_boost + phishing_amp, 100), 1)

    is_compound  = len(threats_detected) >= 2
    detected_set = frozenset(threats_detected)

    # Exact match first
    compound_label: Optional[str] = COMPOUND_THREAT_LABELS.get(detected_set)

    # Subset match fallback (handles partial combinations gracefully)
    if not compound_label:
        for key, label in COMPOUND_THREAT_LABELS.items():
            if key.issubset(detected_set) and len(key) >= 2:
                compound_label = label
                break

    if not compound_label:
        if len(threats_detected) >= 3:  compound_label = "Multi-Vector Attack"
        elif is_compound:               compound_label = "Compound Threat"
        elif threats_detected:          compound_label = threats_detected[0]
        else:                           compound_label = "No Threat Detected"

    return {
        "fusion_score":          fusion_score,
        "fusion_verdict":        _verdict(fusion_score),
        "threats_detected":      threats_detected,
        "per_module_scores":     per_module_scores,
        "is_compound_threat":    is_compound,
        "compound_threat_label": compound_label,
        "modules_triggered": len([s for s in scores if s > 0]),
    }