import base64
import hashlib
from typing import Tuple

from app.core.exceptions import ValidationException

ALLOWED_IMAGE_MIMES = {"image/jpeg", "image/png", "image/webp"}
ALLOWED_VIDEO_MIMES = {"video/mp4"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_VIDEO_BYTES = 12 * 1024 * 1024


def validate_uploaded_media(
    mime_type: str,
    base64_data: str,
) -> Tuple[bytes, str, str, str]:
    """
    Validates base64-encoded user media uploads using magic-byte header verification
    and strict payload size limits without storing unverified binaries.
    Returns: (raw_bytes, normalized_base64, sha256_hash, normalized_mime_type)
    """
    norm_mime = (mime_type or "").split(";")[0].strip().lower()
    if norm_mime == "image/jpg":
        norm_mime = "image/jpeg"

    if norm_mime not in ALLOWED_IMAGE_MIMES and norm_mime not in ALLOWED_VIDEO_MIMES:
        raise ValidationException(
            f"Unsupported media type '{mime_type}'. Allowed: JPEG, PNG, WebP images or short MP4 videos."
        )

    payload = (base64_data or "").strip()
    if payload.startswith("data:") and "," in payload:
        payload = payload.split(",", 1)[1].strip()

    if not payload:
        raise ValidationException("Uploaded media payload cannot be empty.")

    try:
        raw_bytes = base64.b64decode(payload, validate=True)
    except Exception as exc:
        raise ValidationException(f"Invalid base64 media encoding: {exc}") from exc

    max_allowed = MAX_VIDEO_BYTES if norm_mime in ALLOWED_VIDEO_MIMES else MAX_IMAGE_BYTES
    if len(raw_bytes) == 0:
        raise ValidationException("Uploaded file is empty.")
    if len(raw_bytes) > max_allowed:
        raise ValidationException(
            f"File exceeds the {max_allowed // (1024 * 1024)} MB upload limit for {norm_mime}."
        )

    # Magic-byte header verification
    if norm_mime == "image/jpeg":
        if not raw_bytes.startswith(b"\xff\xd8\xff"):
            raise ValidationException("File contents do not match a valid JPEG image signature.")
    elif norm_mime == "image/png":
        if not raw_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
            raise ValidationException("File contents do not match a valid PNG image signature.")
    elif norm_mime == "image/webp":
        if not (len(raw_bytes) >= 12 and raw_bytes[:4] == b"RIFF" and raw_bytes[8:12] == b"WEBP"):
            raise ValidationException("File contents do not match a valid WebP image signature.")
    elif norm_mime == "video/mp4":
        if not (len(raw_bytes) >= 12 and raw_bytes[4:8] == b"ftyp"):
            raise ValidationException("File contents do not match a valid MP4 video signature.")

    content_hash = hashlib.sha256(raw_bytes).hexdigest()
    canonical_b64 = base64.b64encode(raw_bytes).decode("ascii")
    return raw_bytes, canonical_b64, content_hash, norm_mime
