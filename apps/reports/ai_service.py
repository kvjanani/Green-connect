"""
AI image and description analysis service for GreenConnect.
Uses Google Gemini Python SDK (google-genai) when GEMINI_API_KEY is configured,
and falls back to a clearly labelled Demo AI Mode when no key is set.
"""
import json
import logging
import re

from django.conf import settings
from PIL import Image

from apps.core.utils import sanitize_text

logger = logging.getLogger(__name__)

VALID_AI_CATEGORIES = {
    "waste",
    "water",
    "air",
    "drainage",
    "trees",
    "noise",
    "cleanliness",
    "other",
}
VALID_SEVERITIES = {"low", "medium", "high", "critical"}
VALID_PRIORITIES = {"low", "medium", "high", "urgent"}

CATEGORY_TO_DEFAULT_DEPARTMENT = {
    "waste": "Sanitation Department",
    "water": "Water Works Department",
    "drainage": "Drainage Department",
    "trees": "Parks and Forestry Department",
    "air": "Environmental Health Department",
    "noise": "Environmental Health Department",
    "cleanliness": "Municipal Cleaning Department",
    "other": "Municipal Cleaning Department",
}


def validate_ai_payload(payload):
    """Validate and normalize structured AI JSON output before saving or returning."""
    if not isinstance(payload, dict):
        raise ValueError("AI response must be a JSON object.")

    raw_category = str(payload.get("category", "other")).strip().lower()
    category = raw_category if raw_category in VALID_AI_CATEGORIES else "other"

    try:
        confidence = float(payload.get("confidence", 0))
    except (TypeError, ValueError):
        confidence = 0.0
    confidence = round(max(0.0, min(100.0, confidence)), 1)

    raw_severity = str(payload.get("severity", "medium")).strip().lower()
    severity = raw_severity if raw_severity in VALID_SEVERITIES else "medium"

    raw_priority = str(payload.get("priority", "medium")).strip().lower()
    priority = raw_priority if raw_priority in VALID_PRIORITIES else "medium"

    suggested_department = sanitize_text(
        payload.get("suggested_department") or CATEGORY_TO_DEFAULT_DEPARTMENT.get(category, "Municipal Cleaning Department"),
        max_length=120,
    )
    summary = sanitize_text(
        payload.get("summary") or "Environmental issue flagged for municipal review.",
        max_length=600,
    )
    recommended_action = sanitize_text(
        payload.get("recommended_action") or "Dispatch field team to inspect and verify the site.",
        max_length=400,
    )
    requires_human_review = bool(payload.get("requires_human_review", True))

    return {
        "category": category,
        "confidence": confidence,
        "severity": severity,
        "priority": priority,
        "suggested_department": suggested_department,
        "summary": summary,
        "recommended_action": recommended_action,
        "requires_human_review": requires_human_review,
    }


def _extract_json_block(text):
    """Extract a JSON object from model text output safely."""
    if not text:
        raise ValueError("Empty AI response.")
    cleaned = text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        brace_match = re.search(r"(\{.*\})", cleaned, re.DOTALL)
        if brace_match:
            cleaned = brace_match.group(1)
    return json.loads(cleaned)


def _generate_demo_analysis(*, title, description, category_hint=None, has_image=False, image_count=0):
    """
    Simulated rule-based suggestion used ONLY when GEMINI_API_KEY is missing.
    Explicitly marked as Demo AI Mode.
    """
    text_blob = f"{title} {description}".lower()

    category = "other"
    if category_hint and getattr(category_hint, "ai_key", None) in VALID_AI_CATEGORIES:
        category = category_hint.ai_key

    keyword_category_map = [
        ("drainage", ["drain", "sewage", "sewer", "manhole", "flood", "clog", "stormwater", "overflowing drain"]),
        ("water", ["water leak", "pipe burst", "broken pipe", "leaking", "tap", "hydrant", "water main"]),
        ("waste", ["garbage", "trash", "dump", "dumping", "bin", "waste", "plastic", "rubbish", "landfill"]),
        ("trees", ["tree", "branch", "fallen", "uprooted", "stump", "park", "foliage"]),
        ("air", ["smoke", "burning", "fumes", "emission", "dust", "smog", "odor", "toxic air"]),
        ("noise", ["noise", "loud", "siren", "generator", "construction noise", "decibel"]),
        ("cleanliness", ["street", "litter", "sidewalk", "sweeping", "alley", "dirty"]),
    ]
    for candidate, keywords in keyword_category_map:
        if any(kw in text_blob for kw in keywords):
            category = candidate
            break

    critical_terms = ["sewage", "toxic", "chemical", "live wire", "blocked road", "flooding", "burst main", "hospital", "school"]
    high_terms = ["overflowing", "large", "hazard", "urgent", "broken", "fallen", "smoke", "leak", "heavy"]
    low_terms = ["minor", "small", "cosmetic", "occasional"]

    if any(t in text_blob for t in critical_terms):
        severity, priority = "critical", "urgent"
    elif any(t in text_blob for t in high_terms):
        severity, priority = "high", "high"
    elif any(t in text_blob for t in low_terms):
        severity, priority = "low", "low"
    else:
        severity, priority = "medium", "medium"

    base_confidence = 72.0 if has_image else 58.0
    if len(description.strip()) > 60:
        base_confidence += 9.5
    if image_count > 1:
        base_confidence += 4.5
    confidence = min(92.0, round(base_confidence, 1))

    suggested_department = CATEGORY_TO_DEFAULT_DEPARTMENT.get(category, "Municipal Cleaning Department")
    if category_hint and category_hint.default_department:
        suggested_department = category_hint.default_department.name

    action_map = {
        "waste": "Schedule collection crew and sanitation inspection within 24 hours; clear overflow and sanitize surrounding area.",
        "water": "Dispatch Water Works repair crew to isolate the leak, assess pressure loss, and repair damaged piping.",
        "drainage": "Send Drainage team with clearing equipment to unblock flow and inspect for sewage contamination.",
        "trees": "Deploy Parks and Forestry arborist team to secure the site, clear fallen limbs, and assess tree stability.",
        "air": "Assign Environmental Health inspector to investigate emission source and measure air quality.",
        "noise": "Conduct Environmental Health acoustic check during peak hours and verify municipal noise compliance.",
        "cleanliness": "Route Municipal Cleaning team for street sweeping, litter removal, and bin check.",
        "other": "Assign municipal field officer to perform on-site verification and route to the appropriate unit.",
    }

    evidence_note = (
        f"with {image_count or 1} photo(s) attached"
        if has_image
        else "without photo evidence (on-site verification recommended)"
    )

    payload = validate_ai_payload(
        {
            "category": category,
            "confidence": confidence,
            "severity": severity,
            "priority": priority,
            "suggested_department": suggested_department,
            "summary": (
                f"Demo AI Mode suggestion based on report keywords and category context ({evidence_note}). "
                f"Appears to be a {severity}-severity {category} issue requiring {suggested_department} attention."
            ),
            "recommended_action": action_map.get(category, action_map["other"]),
            "requires_human_review": True if not has_image or severity in ("high", "critical") else False,
        }
    )

    return {
        "result": payload,
        "is_demo_mode": True,
        "model_name": "demo-rule-engine",
        "api_failed": False,
    }


def analyze_report_with_ai(*, title, description, category_hint=None, image_files=None):
    """
    Analyze report title, description, and optional uploaded images.
    Returns dict with keys: result, is_demo_mode, model_name, api_failed.
    """
    title = sanitize_text(title, max_length=200)
    description = sanitize_text(description, max_length=2000)
    image_files = image_files or []
    has_image = len(image_files) > 0

    api_key = getattr(settings, "GEMINI_API_KEY", "").strip()
    if not api_key:
        return _generate_demo_analysis(
            title=title,
            description=description,
            category_hint=category_hint,
            has_image=has_image,
            image_count=len(image_files),
        )

    model_name = getattr(settings, "GEMINI_MODEL", "gemini-2.5-flash")
    prompt = (
        "You are an AI triage assistant for GreenConnect, a municipal environmental issue reporting platform.\n"
        "Analyze the citizen's report description and any attached images, then return ONLY valid JSON matching this exact schema:\n"
        "{\n"
        '  "category": "waste | water | air | drainage | trees | noise | cleanliness | other",\n'
        '  "confidence": 0,\n'
        '  "severity": "low | medium | high | critical",\n'
        '  "priority": "low | medium | high | urgent",\n'
        '  "suggested_department": "string",\n'
        '  "summary": "short plain-language explanation",\n'
        '  "recommended_action": "string",\n'
        '  "requires_human_review": true\n'
        "}\n"
        f"Citizen selected category hint: {category_hint.name if category_hint else 'None'}\n"
        f"Issue title: {title}\n"
        f"Issue description: {description}\n"
        "Confidence must be a number from 0 to 100. Keep summary and recommended_action concise and objective."
    )

    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=api_key)
        contents = [prompt]
        for img_file in image_files[:3]:
            try:
                img_file.seek(0)
                pil_img = Image.open(img_file)
                pil_img.load()
                contents.append(pil_img)
                img_file.seek(0)
            except Exception:
                logger.warning("Skipped unreadable image during Gemini analysis.")

        response = client.models.generate_content(
            model=model_name,
            contents=contents,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                temperature=0.2,
            ),
        )
        parsed = _extract_json_block(getattr(response, "text", ""))
        validated = validate_ai_payload(parsed)
        return {
            "result": validated,
            "is_demo_mode": False,
            "model_name": model_name,
            "api_failed": False,
        }
    except Exception as exc:
        # Log safely without exposing user PII or API keys
        logger.warning("Gemini AI analysis failed (%s); using safe fallback suggestion.", type(exc).__name__)
        fallback = _generate_demo_analysis(
            title=title,
            description=description,
            category_hint=category_hint,
            has_image=has_image,
            image_count=len(image_files),
        )
        fallback["result"]["requires_human_review"] = True
        fallback["result"]["summary"] = (
            "Live AI review was temporarily unavailable; fallback triage suggestion generated for human verification."
        )
        fallback["api_failed"] = True
        return fallback
