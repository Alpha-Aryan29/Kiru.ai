# backend/app/detectors/mitre_classifier.py

# Your existing detectors already classify threats.
# This file maps their output to MITRE tactic names.

DETECTOR_TO_MITRE = {
    # ── EXISTING entries preserved exactly ───────────────────────────────────
    "phishing": "initial-access",
    "spearphishing": "initial-access",
    "phishing threat": "initial-access",
    "malicious_url": "initial-access",
    "malicious url": "initial-access",
    "url threat": "initial-access",
    "ai-generated_content": "execution",
    "ai_generated_content": "execution",
    "ai generated content": "execution",
    "ai content": "execution",
    "prompt_injection": "execution",
    "prompt injection": "execution",
    "prompt injection threat": "execution",
    "anomaly": "discovery",
    "login anomaly": "discovery",
    "anomalous login": "discovery",
    "anomaly threat": "discovery",
    "port_scan": "reconnaissance",
    "port scan": "reconnaissance",
    "unusual_traffic": "command-and-control",
    "deepfake": "initial-access",
    "deepfake threat": "initial-access",
    "compound threat": "privilege-escalation",
    "compound_threat": "privilege-escalation",
    "multi-vector threat": "privilege-escalation",
    "malware": "execution",
    "ransomware": "impact",
    "brute_force": "credential-access",
    "brute force": "credential-access",
    "privilege_escalation": "privilege-escalation",
    "lateral_movement": "lateral-movement",
    "data_exfiltration": "exfiltration",
    "exfiltration": "exfiltration",
    "c2": "command-and-control",
    "command and control": "command-and-control",

    # ── NEW: actual threat_type strings your detectors return ─────────────────
    # These are what map_to_mitre receives after .lower().replace(" ", "_")

    # Phishing email
    "phishing_email_/_message":             "initial-access",
    "phishing_email_//_message":            "initial-access",

    # Smishing
    "smishing_/_sms_phishing":              "initial-access",
    "smishing_//_sms_phishing":             "initial-access",
    "smishing":                             "initial-access",
    "sms_phishing":                         "initial-access",

    # Brand impersonation
    "brand_impersonation":                  "initial-access",
    "brand impersonation":                  "initial-access",

    # Email header
    "email_header_anomaly":                 "initial-access",
    "email header anomaly":                 "initial-access",

    # Prompt injection (actual string)
    "prompt_injection_attack":              "execution",
    "prompt injection attack":              "execution",

    # AI content (actual string)
    "ai-generated_malicious_content":       "execution",
    "ai_generated_malicious_content":       "execution",

    # Anomalous login (actual string)
    "anomalous_login_activity":             "discovery",
    "anomalous login activity":             "discovery",

    # Compound labels from fusion_engine.py
    "smishing_+_malicious_url":             "initial-access",
    "branded_smishing_attack":              "initial-access",
    "phishing_+_brand_impersonation":       "initial-access",
    "brand_phishing_+_malicious_url":       "initial-access",
    "phishing_+_malicious_url":             "initial-access",
    "phishing_+_prompt_injection":          "execution",
    "phishing_+_header_spoofing":           "initial-access",
    "spoofed_brand_email":                  "initial-access",
    "full-spectrum_phishing_attack":        "initial-access",
    "elite_phishing_campaign":              "initial-access",
    "ai-crafted_phishing_attack":           "execution",
    "multi-vector_ai_phishing_attack":      "execution",
    "malicious_url_+_injection":            "execution",
    "multi-vector_attack":                  "privilege-escalation",
}
TACTIC_ORDER = [
    "reconnaissance", "resource-development", "initial-access",
    "execution", "persistence", "privilege-escalation",
    "defense-evasion", "credential-access", "discovery",
    "lateral-movement", "collection", "command-and-control",
    "exfiltration", "impact"
]

def map_to_mitre(threat_type: str) -> dict:
    threat_type_clean = threat_type.lower().replace(" ", "_")
    
    # If it's an error — return None so UI can handle it
    if "error" in threat_type_clean or "analysis_error" in threat_type_clean:
        return None
    
    tactic = DETECTOR_TO_MITRE.get(threat_type_clean, None)
    
    if not tactic:
        return None
    
    return {
        "tactic": tactic,
        "stage": TACTIC_ORDER.index(tactic) + 1,
        "total_stages": 14,
        "tactic_display": tactic.replace("-", " ").title()
    }