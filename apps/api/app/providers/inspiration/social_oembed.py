import json
from typing import Optional
from urllib.parse import quote_plus

from app.core.logging import logger
from app.core.url_validator import fetch_safe_url_bytes
from app.providers.inspiration.base import ExtractedSourceContent, SimpleHtmlTextParser


class SocialOEmbedInspirationAdapter:
    """
    Platform-compliant metadata-first extractor for TikTok and Instagram links.
    Uses public oEmbed/OpenGraph metadata and gracefully requests user captions or
    screenshots when login walls or anti-bot restrictions block public metadata.
    """

    TIKTOK_OEMBED = "https://www.tiktok.com/oembed"

    @classmethod
    async def extract(
        cls,
        url: str,
        platform: str,
        user_caption: Optional[str] = None,
    ) -> ExtractedSourceContent:
        title: Optional[str] = None
        author: Optional[str] = None
        thumbnail_url: Optional[str] = None
        parts: list[str] = []

        if platform == "tiktok":
            oembed_url = f"{cls.TIKTOK_OEMBED}?url={quote_plus(url)}"
            try:
                body, _, status_code = await fetch_safe_url_bytes(oembed_url, max_bytes=262_144)
                if status_code == 200 and body:
                    data = json.loads(body.decode("utf-8", errors="ignore"))
                    caption = str(data.get("title") or "").strip()
                    author = str(data.get("author_name") or "").strip() or None
                    thumbnail_url = str(data.get("thumbnail_url") or "").strip() or None
                    if caption:
                        title = caption[:180]
                        parts.append(f"TikTok Caption: {caption}")
            except Exception as exc:
                logger.warning(f"TikTok oEmbed failed for '{url}': {exc}")
        elif platform == "instagram":
            # Respect login walls: public OpenGraph attempt only, zero cookies/bypass
            try:
                body, _, status_code = await fetch_safe_url_bytes(url, max_bytes=524_288)
                if status_code == 200 and body:
                    html = body.decode("utf-8", errors="ignore")
                    if "accounts/login" not in html[:1000].lower():
                        parser = SimpleHtmlTextParser(max_chars=4000)
                        parser.feed(html)
                        og_title = parser.meta.get("og:title")
                        og_desc = parser.meta.get("og:description")
                        thumbnail_url = parser.meta.get("og:image") or None
                        if og_title and "login" not in og_title.lower():
                            title = og_title[:180]
                            parts.append(og_title)
                        if og_desc and "log in to instagram" not in og_desc.lower():
                            parts.append(og_desc)
            except Exception as exc:
                logger.warning(f"Instagram public metadata unavailable for '{url}': {exc}")

        if user_caption and user_caption.strip():
            parts.append(f"User-provided caption: {user_caption.strip()}")

        combined = "\n".join(p for p in parts if p).strip()
        if not combined:
            return ExtractedSourceContent(
                source_type=platform,
                source_url=url,
                title=title,
                author_or_publisher=author or platform.title(),
                thumbnail_url=thumbnail_url,
                text_content="",
                extraction_status="manual_input_required",
                extraction_mode="oembed_only",
                uncertainty_notes=(
                    f"{platform.title()} restricted automated metadata access or requires login. "
                    "Paste the post caption or upload a screenshot to extract places cleanly."
                ),
            )

        used_user_caption = bool(user_caption and user_caption.strip())
        return ExtractedSourceContent(
            source_type=platform,
            source_url=url,
            title=title or f"{platform.title()} Travel Inspiration",
            author_or_publisher=author or platform.title(),
            thumbnail_url=thumbnail_url,
            text_content=combined[:12000],
            extraction_status="completed",
            extraction_mode="user_text" if used_user_caption and len(parts) == 1 else "oembed_plus_metadata",
            uncertainty_notes=(
                "Metadata-first extraction from public caption/tags (social video binary was not downloaded)."
            ),
        )
