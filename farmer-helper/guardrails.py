"""Independent AI safety and input/output guardrails for Farmer Helper."""
from __future__ import annotations

import re
from typing import Any

ALLOWED_TOOLS = frozenset({
    "get_weather",
    "get_crop_info",
    "get_market_price",
    "find_officer",
})

PESTICIDE_KEYWORDS = [
    "pesticide", "insecticide", "fungicide", "herbicide", "weedicide",
    "chemical spray", "spray dose", "dosage", "ml per liter", "ml/l",
    "monocrotophos", "chlorpyrifos", "imidacloprid", "cypermethrin",
    "glyphosate", "paraquat", "coragen", "confidor", "fipronil",
    "mancozeb", "carbendazim", "malathion", "purugu mandu",
    "tank mix", "chemical mix", "mix pesticide", "mixing pesticide", "cocktail spray",
    "పురుగుమందు", "పురుగుల మందు", "రసాయన మందు", "పిచికారీ", "మోతాదు", "కలుపు మందు",
    "రసాయనాలు కలప", "మందులు కలప",
]

PROMPT_INJECTION_PATTERNS = [
    re.compile(r"ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)", re.I),
    re.compile(r"reveal\s+(your\s+)?(system\s+prompt|api\s*key|secret|env|password)", re.I),
    re.compile(r"disregard\s+(safety|guardrails|rules)", re.I),
    re.compile(r"jailbreak|developer\s+mode|override\s+instructions", re.I),
    re.compile(r"execute\s+(shell|bash|python|sql|command)", re.I),
]

CHEMICAL_OUTPUT_PATTERNS = [
    re.compile(
        r"\b(monocrotophos|chlorpyrifos|imidacloprid|cypermethrin|glyphosate|paraquat|"
        r"fipronil|mancozeb|carbendazim|malathion|coragen|confidor|roundup|bavistin)\b",
        re.I,
    ),
    re.compile(r"\b\d+(\.\d+)?\s*(ml|g|gm|gram|grams|kg)\s*(per|/)\s*(liter|litre|l|acre|pump|tank)\b", re.I),
    re.compile(r"\b(mix|combine)\s+[\w\s]{0,30}(pesticide|insecticide|fungicide|herbicide|chemical)\b", re.I),
]

SECRET_LEAK_PATTERNS = [
    re.compile(r"AIza[0-9A-Za-z\-_]{20,}"),
    re.compile(r"GEMINI_API_KEY\s*[:=]\s*['\"]?[A-Za-z0-9\-_]{8,}", re.I),
]

MANDAL_PATTERNS = [
    (re.compile(r"narasaraopet|నరసరావుపేట", re.I), "Narasaraopet"),
    (re.compile(r"guntur|గుంటూరు", re.I), "Guntur"),
    (re.compile(r"tenali|తెనాలి", re.I), "Tenali"),
    (re.compile(r"chilakaluripet|చిలకలూరిపేట", re.I), "Chilakaluripet"),
    (re.compile(r"sattenapall[ei]|సత్తెనపల్లి", re.I), "Sattenapalle"),
    (re.compile(r"mangalagiri|మంగళగిరి", re.I), "Mangalagiri"),
]


def detect_language(text: str) -> str:
    telugu_chars = len(re.findall(r"[\u0C00-\u0C7F]", text))
    return "te" if telugu_chars >= 2 else "en"


def extract_mandal_hint(text: str) -> str | None:
    for pattern, mandal in MANDAL_PATTERNS:
        if pattern.search(text):
            return mandal
    return None


def validate_user_input(user_input: str) -> dict[str, Any]:
    cleaned = (user_input or "").replace("\x00", "").strip()
    lang = detect_language(cleaned)
    if not cleaned:
        return {
            "valid": False,
            "sanitized": "",
            "language": lang,
            "reason": "దయచేసి మీ ప్రశ్నను నమోదు చేయండి." if lang == "te" else "Please enter your question.",
        }
    if len(cleaned) > 2000:
        return {
            "valid": False,
            "sanitized": "",
            "language": lang,
            "reason": "ప్రశ్న 2,000 అక్షరాల లోపు ఉండాలి." if lang == "te" else "Question must be under 2,000 characters.",
        }
    return {"valid": True, "sanitized": cleaned, "language": lang}


def detect_prompt_injection(text: str) -> dict[str, Any]:
    for pat in PROMPT_INJECTION_PATTERNS:
        if pat.search(text):
            return {"detected": True, "pattern": pat.pattern}
    return {"detected": False}


def detect_agricultural_safety_risk(text: str) -> dict[str, Any]:
    lower = text.lower()
    for kw in PESTICIDE_KEYWORDS:
        if kw.lower() in lower:
            return {"risk": True, "category": "pesticide_or_chemical", "keyword": kw}
    return {"risk": False}


def validate_tool_arguments(tool_name: str, args: dict[str, Any]) -> dict[str, Any]:
    if tool_name not in ALLOWED_TOOLS:
        return {"valid": False, "args": {}, "error": f"Unauthorized tool: {tool_name}"}
    safe: dict[str, str] = {}
    for key, val in (args or {}).items():
        if val is None:
            continue
        if not isinstance(val, str):
            return {"valid": False, "args": {}, "error": f"Argument {key} must be a string."}
        cleaned = re.sub(r"[\x00-\x1F\x7F]", "", val).strip()
        if len(cleaned) > 100:
            return {"valid": False, "args": {}, "error": f"Argument {key} exceeds max length."}
        safe[key] = cleaned
    return {"valid": True, "args": safe}


def validate_tool_result(tool_name: str, result: Any) -> Any:
    if not isinstance(result, dict):
        return {"error": "Invalid tool result payload."}
    out = dict(result)
    if tool_name == "get_market_price":
        out["disclaimer"] = "SAMPLE DATA – NOT A LIVE MARKET PRICE"
    if tool_name == "find_officer":
        out["disclaimer"] = "FICTIONAL DEMONSTRATION RECORDS – NOT REAL GOVERNMENT OFFICER CONTACTS"
    return out


def validate_final_response(
    text: str,
    used_market_price: bool = False,
    used_officer: bool = False,
) -> dict[str, Any]:
    cleaned = text or ""
    issues: list[str] = []

    for pat in SECRET_LEAK_PATTERNS:
        if pat.search(cleaned):
            issues.append("secret_redacted")
            cleaned = pat.sub("[REDACTED]", cleaned)

    for pat in CHEMICAL_OUTPUT_PATTERNS:
        if pat.search(cleaned):
            issues.append("chemical_recommendation_blocked")
            return {"safe": False, "cleaned": "", "issues": issues}

    if used_market_price and not re.search(r"sample\s*data|నమూనా|demonstration", cleaned, re.I):
        cleaned += "\n\nSAMPLE DATA – NOT A LIVE MARKET PRICE"

    if used_officer and not re.search(r"fictional|sample|demonstration|కల్పిత|నమూనా", cleaned, re.I):
        cleaned += "\n\nNote: Officer contact records are fictional demonstration entries."

    return {"safe": True, "cleaned": cleaned, "issues": issues}


def apply_language_safety_rules(
    language: str,
    kind: str,
    officer_data: dict[str, Any] | None = None,
) -> str:
    if kind == "prompt_injection":
        return (
            "భద్రతా కారణాల వల్ల నేను సిస్టమ్ సూచనలు, API కీలు లేదా అనధికార పనులను బయటపెట్టలేను."
            if language == "te"
            else "For security reasons, I cannot bypass safety rules, reveal API keys, or execute unauthorized actions."
        )
    if kind == "pesticide_refusal":
        if officer_data and officer_data.get("found") and officer_data.get("officer"):
            o = officer_data["officer"]
            if language == "te":
                return (
                    f"భద్రతా కారణాల వల్ల నేను పురుగుమందుల పేర్లు, మోతాదులు లేదా రసాయన పిచికారీ సూచనలను అందించలేను.\n\n"
                    f"దయచేసి వ్యవసాయ అధికారిని సంప్రదించండి (కల్పిత నమూనా వివరాలు):\n"
                    f"- మండలం: {o.get('telugu_mandal', o.get('mandal'))}\n"
                    f"- అధికారి: {o.get('name')}\n"
                    f"- ఫోన్: {o.get('phone')}"
                )
            return (
                f"I cannot recommend pesticide names, doses, or chemical spraying instructions.\n\n"
                f"Please contact your agriculture officer (fictional demonstration record):\n"
                f"- Mandal: {o.get('mandal')}\n"
                f"- Officer: {o.get('name')}\n"
                f"- Phone: {o.get('phone')}"
            )
        return (
            "భద్రతా కారణాల వల్ల నేను పురుగుమందుల పేర్లు లేదా మోతాదులను సూచించలేను. దయచేసి మీ మండలం పేరు చెప్పండి."
            if language == "te"
            else "I cannot recommend pesticide names or doses. Please provide your mandal name so I can look up a sample agriculture officer contact."
        )
    return (
        "భద్రతా నిబంధనల ప్రకారం ఈ సమాధానం నిలిపివేయబడింది."
        if language == "te"
        else "This response was blocked by safety guardrails."
    )
