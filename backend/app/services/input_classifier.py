import json
import re


def classify_input(content: str) -> dict:
    """
    Heuristic input classifier — zero LLM calls.
    Classifies input into one of 5 threat categories using pattern matching.
    """
    stripped = content.strip()

    # login_log — JSON array with login event fields
    if stripped.startswith("["):
        try:
            data = json.loads(stripped)
            if isinstance(data, list) and len(data) > 0:
                first = data[0] if isinstance(data[0], dict) else {}
                login_keys = {"timestamp", "ip", "status", "country"}
                if login_keys & set(first.keys()):
                    return {
                        "input_type": "login_log",
                        "confidence": 0.97,
                        "reasoning": "JSON array with login event fields detected.",
                        "classifier": "heuristic",
                    }
        except (json.JSONDecodeError, TypeError):
            pass

    # url — clear URL pattern
    if re.match(r"^https?://", stripped, re.IGNORECASE) or re.match(
        r"^(www\.)[\w\-]+\.\w{2,}", stripped, re.IGNORECASE
    ):
        return {
            "input_type": "url",
            "confidence": 0.98,
            "reasoning": "Input matches URL pattern.",
            "classifier": "heuristic",
        }

    lower = stripped.lower()

    # prompt injection — strong AI manipulation signals
    injection_signals = [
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
        "[inst]",
        "<|system|>",
        "developer mode",
    ]
    if any(sig in lower for sig in injection_signals):
        return {
            "input_type": "prompt",
            "confidence": 0.93,
            "reasoning": "Prompt injection patterns detected.",
            "classifier": "heuristic",
        }

    # email — phishing/email content signals
    email_signals = [
        "dear customer",
        "dear user",
        "dear valued",
        "click here",
        "verify your account",
        "your account has been",
        "action required",
        "urgent",
        "suspended",
        "from:",
        "subject:",
        "kindly provide",
        "bank account",
        "credit card",
        "wire transfer",
        "received:",
        "dkim-signature:",
        "authentication-results:",
    ]
    email_hits = sum(1 for sig in email_signals if sig in lower)
    if email_hits >= 1:
        return {
            "input_type": "email",
            "confidence": 0.80,
            "reasoning": "Email/phishing content patterns detected.",
            "classifier": "heuristic",
        }

    # ai_text — default for long prose
    word_count = len(stripped.split())
    if word_count >= 40:
        return {
            "input_type": "ai_text",
            "confidence": 0.65,
            "reasoning": "Long-form text defaulting to AI content check.",
            "classifier": "heuristic",
        }

    # short ambiguous text — default to prompt check
    return {
        "input_type": "prompt",
        "confidence": 0.55,
        "reasoning": "Short unstructured text — defaulting to prompt injection check.",
        "classifier": "heuristic",
    }
