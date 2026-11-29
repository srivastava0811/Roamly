import json
import re
from typing import Optional
from urllib.parse import quote_plus

from app.core.logging import logger
from app.core.url_validator import fetch_safe_url_bytes
from app.providers.inspiration.base import ExtractedSourceContent, SimpleHtmlTextParser


class YouTubeInspirationAdapter:
    """
    Metadata-first extractor for YouTube URLs.
    Queries public YouTube oEmbed and page description metadata—never downloads video streams.
    """

    OEMBED_ENDPOINT = "https://www.youtube.com/oembed"

    @classmethod
    async def extract(
        cls,
        url: str,
        user_caption: Optional[str] = None,
    ) -> ExtractedSourceContent:
        title: Optional[str] = None
        author: Optional[str] = None
        thumbnail_url: Optional[str] = None
        description_parts: list[str] = []

        oembed_url = f"{cls.OEMBED_ENDPOINT}?url={quote_plus(url)}&format=json"
        try:
            body, _, status_code = await fetch_safe_url_bytes(oembed_url, max_bytes=262_144)
            if status_code == 200 and body:
                oembed_data = json.loads(body.decode("utf-8", errors="ignore"))
                title = str(oembed_data.get("title") or "").strip() or None
                author = str(oembed_data.get("author_name") or "").strip() or None
                thumbnail_url = str(oembed_data.get("thumbnail_url") or "").strip() or None
        except Exception as exc:
            logger.warning(f"YouTube oEmbed lookup failed for '{url}': {exc}")

        # Best-effort public watch-page meta description, shortDescription, and chapters extraction
        try:
            html_bytes, _, html_status = await fetch_safe_url_bytes(
                url,
                max_bytes=2_500_000,
                truncate_on_limit=True,
            )
            if html_status == 200 and html_bytes:
                html_text = html_bytes.decode("utf-8", errors="ignore")
                parser = SimpleHtmlTextParser(max_chars=4000)
                parser.feed(html_text)
                if not title:
                    title = parser.meta.get("og:title") or parser.page_title or None
                if not thumbnail_url:
                    thumbnail_url = parser.meta.get("og:image") or None
                og_desc = parser.meta.get("og:description") or parser.meta.get("description")
                if not og_desc:
                    meta_desc_match = re.search(
                        r'<meta[^>]+(?:name|property)=["\'](?:og:)?description["\'][^>]+content=["\']([^"\']+)["\']',
                        html_text,
                        re.IGNORECASE,
                    )
                    if meta_desc_match:
                        og_desc = meta_desc_match.group(1).strip()
                if og_desc:
                    description_parts.append(og_desc)

                short_desc_match = re.search(
                    r'"shortDescription":"((?:[^"\\]|\\.)*)"',
                    html_text,
                )
                if short_desc_match:
                    try:
                        decoded_desc = json.loads(f'"{short_desc_match.group(1)}"')
                        if decoded_desc and decoded_desc not in description_parts:
                            description_parts.append(decoded_desc[:8000])
                    except Exception:
                        pass

                # Extract structured chapter titles when present in watch-page JSON
                chapter_matches = re.findall(
                    r'"(?:macroMarkersListItemRenderer|chapterRenderer)":\{[^{}]*?"title":\{"simpleText":"((?:[^"\\]|\\.)*)"\}',
                    html_text,
                )
                boilerplate_chapters = {"intro", "outro", "subscribe", "conclusion", "final thoughts", "sponsors"}
                chapters: list[str] = []
                seen_chapters: set[str] = set()
                for raw_chap in chapter_matches:
                    try:
                        chap_title = str(json.loads(f'"{raw_chap}"')).strip()
                    except Exception:
                        chap_title = raw_chap.strip()
                    norm_chap = chap_title.lower()
                    if (
                        chap_title
                        and norm_chap not in seen_chapters
                        and norm_chap not in boilerplate_chapters
                    ):
                        seen_chapters.add(norm_chap)
                        chapters.append(chap_title)
                if chapters:
                    description_parts.append("Video Chapters:\n" + "\n".join(chapters[:25]))
        except Exception as exc:
            logger.warning(f"YouTube metadata page inspection skipped for '{url}': {exc}")

        if user_caption and user_caption.strip():
            description_parts.append(f"User notes/transcript excerpt: {user_caption.strip()}")

        combined_text = "\n".join(
            part
            for part in [f"Title: {title}" if title else "", *description_parts]
            if part
        ).strip()

        if not combined_text:
            return ExtractedSourceContent(
                source_type="youtube",
                source_url=url,
                title=title,
                author_or_publisher=author,
                thumbnail_url=thumbnail_url,
                text_content="",
                extraction_status="manual_input_required",
                extraction_mode="oembed_only",
                uncertainty_notes=(
                    "YouTube metadata was unavailable or empty. Paste the video description or chapter list "
                    "to extract destinations and places."
                ),
            )

        has_full_desc = len(description_parts) > 0
        return ExtractedSourceContent(
            source_type="youtube",
            source_url=url,
            title=title or "YouTube Travel Video",
            author_or_publisher=author or "YouTube Creator",
            thumbnail_url=thumbnail_url,
            text_content=combined_text[:12000],
            extraction_status="completed" if has_full_desc else "partial_metadata_only",
            extraction_mode="oembed_plus_metadata" if has_full_desc else "oembed_only",
            uncertainty_notes=(
                "Metadata-first extraction: extracted from public video title, description, and chapters "
                "(video stream frames were not downloaded)."
            ),
        )
