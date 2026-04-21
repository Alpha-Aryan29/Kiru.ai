import re
import json
import math
from typing import Dict, Any, List, Tuple
from collections import Counter


def _sentence_std(text: str) -> float:
    sentences = [s.strip() for s in re.split(r"[.!?]+", text) if len(s.strip()) > 10]
    if len(sentences) < 3:
        return 999.0
    lengths = [len(s.split()) for s in sentences]
    mean = sum(lengths) / len(lengths)
    return math.sqrt(sum((l - mean) ** 2 for l in lengths) / len(lengths))


def _lexical_diversity(text: str) -> float:
    words = re.findall(r"\b\w+\b", text.lower())
    return len(set(words)) / len(words) if words else 1.0


def _repeated_bigrams(text: str) -> int:
    words = text.lower().split()
    bigrams = [f"{words[i]} {words[i + 1]}" for i in range(len(words) - 1)]
    counts = Counter(bigrams)
    return sum(1 for c in counts.values() if c > 2)


def _punctuation_monotony(text: str) -> float:
    punct = re.findall(r"[.!?;,:]", text)
    if not punct:
        return 0.0
    return Counter(punct).get(".", 0) / len(punct)


def _statistical_analysis(text: str) -> Tuple[float, List[Dict], List[str]]:
    score = 0.0
    attributions = []
    signals = []

    std = _sentence_std(text)
    if std < 10:
        score += 30
        attributions.append({"feature": "Uniform Sentence Structure", "weight": 30})
        signals.append("Unnaturally uniform sentence lengths — strong AI indicator")
    elif std < 16:
        score += 15
        attributions.append({"feature": "Low Sentence Variance", "weight": 15})
        signals.append("Low sentence length variation — possible AI generation")

    lex = _lexical_diversity(text)
    if lex < 0.52:
        score += 28
        attributions.append({"feature": "Low Lexical Diversity", "weight": 28})
        signals.append("Limited vocabulary variation — AI text pattern")
    elif lex < 0.65:
        score += 14
        attributions.append({"feature": "Moderate Repetition", "weight": 14})

    repeats = _repeated_bigrams(text)
    if repeats > 5:
        c = min(repeats * 3, 22)
        score += c
        attributions.append({"feature": "Repetitive Phrase Patterns", "weight": c})
        signals.append(
            f"High phrase repetition ({repeats} repeated bigrams) — AI writing marker"
        )

    mono = _punctuation_monotony(text)
    if mono > 0.88:
        score += 15
        attributions.append({"feature": "Monotone Punctuation", "weight": 15})
        signals.append("Punctuation uniformity typical of language model output")

    final = min(score, 100)
    total_w = sum(a["weight"] for a in attributions)
    if total_w > 0:
        for a in attributions:
            a["weight"] = round(a["weight"] / total_w * 100, 1)
    attributions.sort(key=lambda x: x["weight"], reverse=True)
    return final, attributions[:5], signals


async def detect(text: str) -> Dict[str, Any]:
    stat_score, attributions, stat_signals = _statistical_analysis(text)

    if len(text.split()) < 40:
        return {
            "risk_score": stat_score,
            "confidence": 55.0,
            "verdict": _verdict(stat_score),
            "threat_type": "AI-Generated Content",
            "signals": stat_signals or ["Text too short for definitive analysis"],
            "feature_weights": attributions,
            "highlighted_segments": [],
        }

    word_count = len(text.split())
    avg_sentence_len = word_count / max(
        len([s.strip() for s in re.split(r"[.!?]+", text) if len(s.strip()) > 10]), 1
    )
    std = _sentence_std(text)
    lex = _lexical_diversity(text)
    repeats = _repeated_bigrams(text)
    mono = _punctuation_monotony(text)

    llm_signals = []
    llm_attrs = []
    suspicious_phrases = []

    if avg_sentence_len > 20 and std < 12:
        llm_signals.append(
            "Long, uniformly structured sentences — typical of language model output"
        )
        llm_attrs.append({"feature": "AI Sentence Pattern", "weight": 20})
    if lex < 0.55 and word_count > 100:
        llm_signals.append(
            "Vocabulary diversity below human baseline for text of this length"
        )
    if repeats > 3:
        llm_signals.append(
            f"Phrase repetition detected ({repeats} recurring bigram patterns)"
        )
    if mono > 0.85:
        llm_signals.append(
            "Punctuation pattern matches language model generation profile"
        )

    if not llm_signals:
        llm_score = stat_score * 0.5
    else:
        llm_score = min(stat_score + len(llm_signals) * 12, 100)

    final_score = round(stat_score * 0.4 + llm_score * 0.6, 1)
    all_signals = list(dict.fromkeys(stat_signals + llm_signals))

    merged_attrs = attributions.copy()
    for la in llm_attrs:
        if not any(a["feature"] == la.get("feature") for a in merged_attrs):
            merged_attrs.append(la)

    return {
        "risk_score": final_score,
        "confidence": round(min(55 + len(all_signals) * 8, 93), 1),
        "verdict": _verdict(final_score),
        "threat_type": "AI-Generated Malicious Content",
        "signals": all_signals[:6],
        "feature_weights": merged_attrs[:5],
        "highlighted_segments": suspicious_phrases[:8],
    }


def _verdict(score: float) -> str:
    if score >= 75:
        return "HIGH"
    elif score >= 50:
        return "MEDIUM"
    elif score >= 25:
        return "LOW"
    return "SAFE"
