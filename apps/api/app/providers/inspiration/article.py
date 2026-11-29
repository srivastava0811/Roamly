from typing import Optional
from urllib.parse import urlparse

from app.core.logging import logger
from app.core.url_validator import fetch_safe_url_bytes
from app.providers.inspiration.base import ExtractedSourceContent, SimpleHtmlTextParser


class ArticleInspirationAdapter:
    """
    SSRF-safe HTML/text extractor for public travel blogs and articles.
    Honors HTTP 401/403/429 blocks gracefully without bypassing paywalls or anti-bot walls.
    """

    @classmethod
    async def extract(
        cls,
        url: str,
        user_caption: Optional[str] = None,
    ) -> ExtractedSourceContent:
        publisher = (urlparse(url).hostname or "").replace("www.", "") or "Travel Article"
        title: Optional[str] = None
        thumbnail_url: Optional[str] = None
        body_text = ""

        try:
            body, content_type, status_code = await fetch_safe_url_bytes(url, max_bytes=2_097_152)
            if status_code in (401, 403, 429):
                if user_caption and user_caption.strip():
                    return ExtractedSourceContent(
                        source_type="article",
                        source_url=url,
                        title=title or f"Excerpt from {publisher}",
                        author_or_publisher=publisher,
                        thumbnail_url=None,
                        text_content=user_caption.strip()[:12000],
                        extraction_status="completed",
                        extraction_mode="user_text",
                        uncertainty_notes=(
                            f"Site returned HTTP {status_code}; analyzed user-provided article excerpt instead."
                        ),
                    )
                return ExtractedSourceContent(
                    source_type="article",
                    source_url=url,
                    title=None,
                    author_or_publisher=publisher,
                    thumbnail_url=None,
                    text_content="",
                    extraction_status="blocked_by_source",
                    extraction_mode="article_html",
                    uncertainty_notes=(
                        f"Publisher blocked automated access (HTTP {status_code}). "
                        "Paste the key paragraphs from the article to analyze them cleanly."
                    ),
                )

            if status_code < 400 and body:
                lower_ct = content_type.lower()
                raw_text = body.decode("utf-8", errors="ignore")
                if "html" in lower_ct or "<html" in raw_text[:400].lower():
                    parser = SimpleHtmlTextParser(max_chars=12000)
                    parser.feed(raw_text)
                    title = parser.meta.get("og:title") or parser.page_title or None
                    thumbnail_url = parser.meta.get("og:image") or None
                    og_desc = parser.meta.get("og:description") or parser.meta.get("description") or ""
                    body_text = "\n".join(p for p in [title or "", og_desc, parser.readable_text] if p).strip()
                else:
                    body_text = raw_text[:12000].strip()
        except Exception as exc:
            logger.warning(f"Article fetch failed for '{url}': {exc}")

        if user_caption and user_caption.strip():
            body_text = "\n".join(p for p in [body_text, f"User excerpt: {user_caption.strip()}"] if p)

        if not body_text:
            return ExtractedSourceContent(
                source_type="article",
                source_url=url,
                title=title,
                author_or_publisher=publisher,
                thumbnail_url=thumbnail_url,
                text_content="",
                extraction_status="manual_input_required",
                extraction_mode="article_html",
                uncertainty_notes=(
                    "Could not extract readable text from this URL. Paste the article text or take a screenshot."
                ),
            )

        return ExtractedSourceContent(
            source_type="article",
            source_url=url,
            title=title or f"Travel Guide ({publisher})",
            author_or_publisher=publisher,
            thumbnail_url=thumbnail_url,
            text_content=body_text[:12000],
            extraction_status="completed",
            extraction_mode="article_html",
            uncertainty_notes=None,
        )
