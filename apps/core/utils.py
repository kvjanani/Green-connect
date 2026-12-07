"""Security, validation, and rate-limiting utility helpers."""
import os
import re
from io import BytesIO

from django.conf import settings
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.utils.html import strip_tags
from PIL import Image


def sanitize_text(value, max_length=None):
    """Strip HTML tags and normalize whitespace for safe public text display."""
    if value is None:
        return ""
    cleaned = strip_tags(str(value)).strip()
    cleaned = re.sub(r"\r\n|\r", "\n", cleaned)
    if max_length and len(cleaned) > max_length:
        cleaned = cleaned[:max_length].strip()
    return cleaned


def validate_uploaded_image(uploaded_file):
    """Validate uploaded image extension, file size, and actual image payload via Pillow."""
    if not uploaded_file:
        return

    max_mb = getattr(settings, "MAX_UPLOAD_IMAGE_SIZE_MB", 5)
    max_bytes = max_mb * 1024 * 1024
    if uploaded_file.size > max_bytes:
        raise ValidationError(f"Image size must not exceed {max_mb} MB.")

    ext = os.path.splitext(uploaded_file.name or "")[1].lower()
    allowed_exts = getattr(settings, "ALLOWED_IMAGE_EXTENSIONS", [".jpg", ".jpeg", ".png", ".webp"])
    if ext not in allowed_exts:
        raise ValidationError(
            f"Unsupported image format '{ext}'. Allowed formats: {', '.join(allowed_exts)}."
        )

    try:
        uploaded_file.seek(0)
        data = uploaded_file.read()
        with Image.open(BytesIO(data)) as img:
            img.verify()
        uploaded_file.seek(0)
    except Exception as exc:
        raise ValidationError("Uploaded file is not a valid image.") from exc


def check_rate_limit(key, limit, window_seconds=3600):
    """Simple cache-backed rate limiter returning (allowed, remaining)."""
    current = cache.get(key, 0)
    if current >= limit:
        return False, 0
    if current == 0:
        cache.set(key, 1, timeout=window_seconds)
    else:
        try:
            cache.incr(key)
        except ValueError:
            cache.set(key, current + 1, timeout=window_seconds)
    return True, max(0, limit - (current + 1))
