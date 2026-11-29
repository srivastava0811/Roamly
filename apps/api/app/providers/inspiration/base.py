from dataclasses import dataclass, field
from html.parser import HTMLParser
from typing import Dict, List, Optional
from urllib.parse import urlparse


@dataclass
class ExtractedSourceContent:
    source_type: str  # youtube | article | instagram | tiktok | text_snippet | image_upload | video_upload
    source_url: Optional[str]
    title: Optional[str]
    author_or_publisher: Optional[str]
    thumbnail_url: Optional[str]
    text_content: str
    extraction_status: str  # completed | partial_metadata_only | manual_input_required | blocked_by_source
    extraction_mode: str
    uncertainty_notes: Optional[str] = None
    inline_media: Optional[Dict[str, str]] = None


def detect_source_platform(url: str) -> str:
    host = (urlparse(url).hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    if host in ("youtube.com", "m.youtube.com", "youtu.be", "music.youtube.com"):
        return "youtube"
    if host in ("instagram.com", "instagr.am") or host.endswith(".instagram.com"):
        return "instagram"
    if host in ("tiktok.com", "vm.tiktok.com", "vt.tiktok.com") or host.endswith(".tiktok.com"):
        return "tiktok"
    return "article"


class SimpleHtmlTextParser(HTMLParser):
    """Lightweight stdlib HTML parser extracting title, OpenGraph meta tags, and readable text."""

    SKIP_TAGS = {"script", "style", "noscript", "svg", "nav", "footer", "header", "aside"}

    def __init__(self, max_chars: int = 12000) -> None:
        super().__init__(convert_charrefs=True)
        self.max_chars = max_chars
        self._skip_depth = 0
        self._in_title = False
        self.title_parts: List[str] = []
        self.meta: Dict[str, str] = {}
        self.text_chunks: List[str] = []
        self._total_chars = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        lower_tag = tag.lower()
        if lower_tag in self.SKIP_TAGS:
            self._skip_depth += 1
        elif lower_tag == "title":
            self._in_title = True
        elif lower_tag == "meta":
            attr_map = {k.lower(): (v or "") for k, v in attrs if k}
            key = (attr_map.get("property") or attr_map.get("name") or "").strip().lower()
            content = attr_map.get("content", "").strip()
            if key and content and key not in self.meta:
                self.meta[key] = content

    def handle_endtag(self, tag: str) -> None:
        lower_tag = tag.lower()
        if lower_tag in self.SKIP_TAGS and self._skip_depth > 0:
            self._skip_depth -= 1
        elif lower_tag == "title":
            self._in_title = False

    def handle_data(self, data: str) -> None:
        cleaned = " ".join(data.split())
        if not cleaned:
            return
        if self._in_title:
            self.title_parts.append(cleaned)
        if self._skip_depth > 0 or self._total_chars >= self.max_chars:
            return
        remaining = self.max_chars - self._total_chars
        snippet = cleaned[:remaining]
        self.text_chunks.append(snippet)
        self._total_chars += len(snippet) + 1

    @property
    def page_title(self) -> str:
        return " ".join(self.title_parts).strip()

    @property
    def readable_text(self) -> str:
        return " ".join(self.text_chunks).strip()
