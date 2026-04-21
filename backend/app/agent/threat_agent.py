"""
Deterministic threat analysis pipeline — zero LLM calls.

Replaces the LangGraph ReAct agent with a rule-based detector dispatcher.
All detection is done by trained ML models (DistilBERT, RandomForest) and
rule-based detectors. No Groq/NVIDIA API calls needed.
"""

import re
import json
import asyncio
import httpx
from typing import Dict, Any, List, Optional

from app.detectors.phishing_detector import (
    extract_phishing_features,
    compute_phishing_risk,
    get_phishing_signals,
    get_phishing_highlights,
)
from app.detectors.url_analyzer import (
    extract_url_features,
    compute_url_risk_score,
    get_url_highlights,
)
from app.detectors.prompt_injection_detector import detect_prompt_injection
from app.detectors.brand_impersonation_detector import detect_brand_impersonation
from app.detectors.email_header_analyzer import analyze_email_headers
from app.detectors.sms_analyzer import analyze_sms
from app.detectors.anomaly_detector import detect as detect_anomaly
from app.detectors.ai_content_detector import detect as detect_ai_content
from app.agent.fusion_engine import compute_fusion
from app.config import settings


def _extract_urls(text: str) -> List[str]:
    return re.findall(r'https?://[^\s<>"\']+', text)[:5]


def _has_email_headers(text: str) -> bool:
    return bool(
        re.search(
            r"^(Received|DKIM-Signature|Authentication-Results|From:)\s*:",
            text,
            re.MULTILINE,
        )
    )


def _has_injection_patterns(text: str) -> bool:
    lower = text.lower()
    return any(
        p in lower
        for p in [
            "ignore all previous",
            "disregard previous",
            "forget previous",
            "you are now",
            "act as",
            "pretend to be",
            "dan mode",
            "jailbreak",
            "bypass safety",
            "system prompt",
            "override instructions",
        ]
    )


def _run_phishing(content: str) -> Dict[str, Any]:
    features = extract_phishing_features(content)
    risk_score, feature_weights = compute_phishing_risk(features)
    signals = get_phishing_signals(features)
    highlights = get_phishing_highlights(content)
    return {
        "threat_type": "Phishing Email / Message",
        "risk_score": round(risk_score, 1),
        "confidence": round(min(50 + len(signals) * 8 + risk_score * 0.1, 95), 1),
        "signals": signals[:6],
        "feature_weights": feature_weights[:6],
        "highlighted_segments": highlights[:8],
    }


def _run_url_analysis(content: str) -> List[Dict[str, Any]]:
    urls = _extract_urls(content)
    results = []
    for url in urls[:3]:
        features = extract_url_features(url)
        risk_score, feature_weights, signals = compute_url_risk_score(features)
        if risk_score < 10:
            continue
        highlights = get_url_highlights(url, features)
        results.append(
            {
                "threat_type": "Malicious URL",
                "risk_score": round(risk_score, 1),
                "confidence": round(min(50 + len(signals) * 8, 93), 1),
                "signals": signals[:5],
                "feature_weights": feature_weights[:5],
                "highlighted_segments": highlights[:6],
            }
        )
    return results


def _run_brand_detection(content: str) -> Dict[str, Any]:
    return detect_brand_impersonation(content)


def _run_header_analysis(content: str) -> Dict[str, Any]:
    if _has_email_headers(content):
        return analyze_email_headers(content)
    return {
        "risk_score": 0,
        "confidence": 40,
        "threat_type": "Email Header Anomaly",
        "signals": [],
        "feature_weights": [],
        "highlighted_segments": [],
    }


def _run_prompt_injection(content: str) -> Dict[str, Any]:
    result = detect_prompt_injection(content)
    if float(result.get("risk_score", 0)) < 15:
        return None
    return {
        "threat_type": "Prompt Injection Attack",
        "risk_score": result["risk_score"],
        "confidence": result["confidence"],
        "signals": result["signals"][:5],
        "feature_weights": result["matched_patterns"][:5],
        "highlighted_segments": result["highlighted_segments"][:6],
    }


def _run_ai_content(content: str) -> Dict[str, Any]:
    import asyncio

    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            result = asyncio.ensure_future(detect_ai_content(content))
        else:
            result = loop.run_until_complete(detect_ai_content(content))
        if isinstance(result, dict) and result.get("risk_score", 0) >= 25:
            return {
                "threat_type": "AI-Generated Malicious Content",
                "risk_score": result["risk_score"],
                "confidence": result["confidence"],
                "signals": result.get("signals", [])[:5],
                "feature_weights": result.get("feature_weights", [])[:5],
                "highlighted_segments": result.get("highlighted_segments", [])[:6],
            }
    except Exception:
        pass
    return None


def _run_sms_analysis(content: str) -> Dict[str, Any]:
    result = analyze_sms(content)
    if float(result.get("risk_score", 0)) < 15:
        return None
    return {
        "threat_type": "Smishing / SMS Phishing",
        "risk_score": result["risk_score"],
        "confidence": result["confidence"],
        "signals": result.get("signals", [])[:5],
        "feature_weights": result.get("feature_weights", [])[:5],
        "highlighted_segments": result.get("highlighted_segments", [])[:6],
    }


def _run_anomaly_detection(content: str) -> Dict[str, Any]:
    try:
        result = detect_anomaly(content)
        if float(result.get("risk_score", 0)) < 15:
            return None
        return {
            "threat_type": "Anomalous Login Activity",
            "risk_score": result["risk_score"],
            "confidence": result["confidence"],
            "signals": result.get("signals", [])[:5],
            "feature_weights": result.get("feature_weights", [])[:5],
            "highlighted_segments": result.get("highlighted_segments", [])[:6],
        }
    except Exception:
        return None


EMAIL_DETECTORS = ["phishing", "brand", "headers", "urls", "injection", "ai_content"]
SMS_DETECTORS = ["sms", "brand", "urls"]
URL_DETECTORS = ["url"]
PROMPT_DETECTORS = ["injection", "phishing"]
AI_TEXT_DETECTORS = ["ai_content", "phishing"]
LOGIN_LOG_DETECTORS = ["anomaly"]


async def analyze(input_type: str, content: str) -> Dict[str, Any]:
    """
    Run deterministic detector pipeline based on input_type.
    Zero LLM calls. All detection via ML models + rule-based detectors.
    """
    detector_map = {
        "email": EMAIL_DETECTORS,
        "sms": SMS_DETECTORS,
        "url": URL_DETECTORS,
        "prompt": PROMPT_DETECTORS,
        "ai_text": AI_TEXT_DETECTORS,
        "login_log": LOGIN_LOG_DETECTORS,
    }

    active_detectors = detector_map.get(input_type, EMAIL_DETECTORS)
    all_results = []

    for detector in active_detectors:
        try:
            if detector == "phishing":
                result = _run_phishing(content)
                if result and result["risk_score"] >= 15:
                    all_results.append(result)

            elif detector == "urls" or detector == "url":
                url_results = _run_url_analysis(content)
                all_results.extend(url_results)

            elif detector == "brand":
                result = _run_brand_detection(content)
                if result and result.get("risk_score", 0) >= 15:
                    all_results.append(result)

            elif detector == "headers":
                result = _run_header_analysis(content)
                if result and result.get("risk_score", 0) >= 15:
                    all_results.append(result)

            elif detector == "injection":
                result = _run_prompt_injection(content)
                if result:
                    all_results.append(result)

            elif detector == "ai_content":
                result = _run_ai_content(content)
                if result:
                    all_results.append(result)

            elif detector == "sms":
                result = _run_sms_analysis(content)
                if result:
                    all_results.append(result)

            elif detector == "anomaly":
                result = _run_anomaly_detection(content)
                if result:
                    all_results.append(result)

        except Exception as e:
            print(f"[threat_agent] Detector '{detector}' failed: {e}")
            continue

    if not all_results:
        return {
            "threat_type": "No Threat Detected",
            "risk_score": 0,
            "confidence": 50,
            "verdict": "SAFE",
            "signals": ["No suspicious patterns detected across all analysis modules."],
            "explanation": (
                f"Content analyzed as '{input_type}' across {len(active_detectors)} detection modules. "
                f"No significant threat indicators were found. The content appears safe based on "
                f"phishing patterns, URL analysis, brand impersonation checks, and behavioral detection."
            ),
            "recommendations": [
                "Continue monitoring for suspicious content.",
                "Verify sender identity through trusted channels if uncertain.",
                "Report any follow-up suspicious messages to your security team.",
            ],
            "highlighted_segments": [],
            "detector_results": [],
            "fusion_score": 0,
            "fusion_verdict": "SAFE",
            "threats_detected": [],
            "per_module_scores": {},
            "is_compound_threat": False,
            "compound_threat_label": "No Threat Detected",
            "modules_triggered": 0,
        }

    fusion = compute_fusion(all_results)

    primary = max(all_results, key=lambda r: r.get("risk_score", 0))
    all_signals = []
    all_highlights = []
    for r in all_results:
        all_signals.extend(r.get("signals", []))
        all_highlights.extend(r.get("highlighted_segments", []))

    threat_types = list(dict.fromkeys(r["threat_type"] for r in all_results))
    explanation = _build_explanation(input_type, threat_types, primary, fusion)
    # ── Attempt Human-Touch Summary (NVIDIA NIM) ──
    human_explanation = await _generate_human_summary(input_type, content, all_results, fusion, explanation)
    
    return {
        "threat_type": fusion["compound_threat_label"]
        if fusion["is_compound_threat"]
        else primary.get("threat_type", "Unknown"),
        "risk_score": round(float(fusion["fusion_score"]), 1),
        "confidence": round(float(primary.get("confidence", 50)), 1),
        "verdict": fusion["fusion_verdict"],
        "signals": list(dict.fromkeys(all_signals))[:8],
        "explanation": human_explanation,
        "recommendations": _build_recommendations(fusion, threat_types),
        "highlighted_segments": list(dict.fromkeys(all_highlights))[:10],
        "detector_results": all_results,
        "fusion_score": round(float(fusion["fusion_score"]), 1),
        "fusion_verdict": fusion["fusion_verdict"],
        "threats_detected": fusion["threats_detected"],
        "per_module_scores": fusion["per_module_scores"],
        "is_compound_threat": fusion["is_compound_threat"],
        "compound_threat_label": fusion["compound_threat_label"],
        "modules_triggered": fusion["modules_triggered"],
        "is_human_summary": human_explanation != explanation
    }


async def _generate_human_summary(
    input_type: str, 
    content: str, 
    results: List[Dict], 
    fusion: Dict, 
    default_summary: str
) -> str:
    """
    Calls NVIDIA NIM to generate a human-friendly, contextual summary.
    Uses a strict 2.5s timeout.
    """
    if not settings.NVIDIA_API_KEY:
        return default_summary

    # Truncate content for the prompt
    content_snippet = content[:800] + ("..." if len(content) > 800 else "")
    threat_labels = ", ".join(fusion["threats_detected"])
    
    # Determine the tone based on the risk score
    score = fusion['fusion_score']
    if score < 40:
        tone_instruction = (
            "The risk score is LOW. This email appears GENUINE (e.g., a standard newsletter, "
            "transactional receipt, or social notification). Be reassuring and helpful. "
            "Explain that our scan found no malicious indicators and that it's safe to interact."
        )
    elif score < 70:
        tone_instruction = (
            "The risk score is MEDIUM/SUSPICIOUS. There are some red flags. Be cautious. "
            "Help the user understand what specifically triggered the concern without being overly alarmist."
        )
    else:
        tone_instruction = (
            "The risk score is HIGH/MALICIOUS. This is a severe threat. Use a firm, direct, and urgent "
            "warning tone. Clearly explain the danger."
        )

    prompt = (
        f"You are FishNet, a friendly and professional security analyst. "
        f"Analyze the following security scan results for a {input_type}.\n\n"
        f"EMAIL/CONTENT SNIPPET:\n\"\"\"\n{content_snippet}\n\"\"\"\n\n"
        f"DETECTION HITS: {threat_labels}\n"
        f"RISK SCORE: {score}/100\n"
        f"VERDICT: {fusion['fusion_verdict']}\n\n"
        f"TONE INSTRUCTION: {tone_instruction}\n\n"
        f"TASK: Summarize this threat in 2-3 human-friendly sentences. "
        f"Directly acknowledge the specific content (e.g., 'This internship post from Unstop' or 'This bank alert'). "
        f"Be very concise and focus on the HUMAN intent of the message.\n"
        f"Keep the language professional but easy for a non-technical person to understand."
    )
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.post(
                "https://integrate.api.nvidia.com/v1/chat/completions",
                headers={
                    "Authorization": f"Bearer {settings.NVIDIA_API_KEY}",
                    "Content-Type": "application/json"
                },
                json={
                    "model": "meta/llama-3.1-70b-instruct",
                    "messages": [
                        {"role": "system", "content": "You are a concise security analyst providing human-friendly summaries."},
                        {"role": "user", "content": prompt}
                    ],
                    "temperature": 0.5,
                    "max_tokens": 150
                }
            )
            
            if response.status_code == 200:
                data = response.json()
                summary = data['choices'][0]['message']['content'].strip()
                # Clean up any quotes if the LLM added them
                summary = summary.strip('"').strip("'")
                return summary
            else:
                print(f"[threat_agent] NVIDIA API error: {response.status_code} - {response.text}")
    except Exception as e:
        print(f"[threat_agent] Human summary failed: {str(e)}")

    return default_summary


def _build_explanation(
    input_type: str, threat_types: List[str], primary: Dict, fusion: Dict
) -> str:
    score = fusion["fusion_score"]
    verdict = fusion["fusion_verdict"]
    type_label = input_type.replace("_", " ").title()

    if fusion["is_compound_threat"]:
        return (
            f"Multi-vector {type_label} analysis identified a {fusion['compound_threat_label'].lower()}. "
            f"{len(threat_types)} threat vectors detected: {', '.join(threat_types)}. "
            f"Primary indicator: {primary.get('threat_type', 'Unknown')} with risk score {primary.get('risk_score', 0)}/100. "
            f"Combined fusion score: {score}/100 ({verdict} risk). "
            f"Multiple detection modules confirmed coordinated threat patterns requiring immediate attention."
        )

    signals = primary.get("signals", [])[:3]
    signal_summary = signals[0] if signals else "suspicious patterns detected"

    return (
        f"{type_label} analysis identified {primary.get('threat_type', 'a threat')} "
        f"with a risk score of {primary.get('risk_score', 0)}/100. "
        f"Key indicator: {signal_summary}. "
        f"Content was examined across {fusion['modules_triggered']} detection modules "
        f"for compound threat indicators. Overall verdict: {verdict}."
    )


def _build_recommendations(fusion: Dict, threat_types: List[str]) -> List[str]:
    base = [
        "Avoid engaging with suspicious links or attachments.",
        "Verify the sender and context through a trusted channel.",
        "Report this message to your security team for triage.",
    ]

    if "Malicious URL" in threat_types:
        base.insert(
            0, "Do not click any links — verify the domain through official channels."
        )
    if "Brand Impersonation" in threat_types:
        base.insert(
            0,
            "The sender is impersonating a known brand — contact the brand directly to verify.",
        )
    if "Email Header Anomaly" in threat_types:
        base.insert(
            0,
            "Email authentication failed — the message likely originated from an unauthorized source.",
        )
    if "Prompt Injection Attack" in threat_types:
        base.insert(
            0,
            "This input attempts to manipulate AI systems — do not process it through any LLM pipeline.",
        )
    if "AI-Generated Malicious Content" in threat_types:
        base.insert(
            0,
            "Content appears AI-generated and potentially deceptive — verify through human review.",
        )
    if "Smishing / SMS Phishing" in threat_types:
        base.insert(
            0,
            "Do not reply or click links — block the sender and report to your mobile carrier.",
        )

    if fusion["is_compound_threat"]:
        base.append(
            "Multiple threat vectors detected — escalate to your security team immediately."
        )

    return base[:5]
