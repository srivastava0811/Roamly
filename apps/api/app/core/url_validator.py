import ipaddress
import socket
from typing import Tuple
from urllib.parse import urljoin, urlparse
import httpx

from app.core.exceptions import ValidationException

DEFAULT_FETCH_HEADERS = {
    "User-Agent": "RoamlyTravelOS/0.1.0 (+https://github.com/srivastava0811/Roamly)",
    "Accept": "text/html,application/json,application/xhtml+xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en-US,en;q=0.9",
}


def _is_blocked_ip(ip_str: str) -> bool:
    """Returns True if the IP belongs to any non-public, loopback, link-local, or reserved range."""
    cleaned = ip_str.split("%")[0].strip("[]")
    ip_obj = ipaddress.ip_address(cleaned)
    return (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
    )


def validate_safe_external_url(raw_url: str) -> str:
    """
    Validates that a user-supplied URL uses HTTPS, points to a public external host,
    and does not resolve to private, loopback, or cloud metadata IP addresses (SSRF protection).
    """
    candidate = (raw_url or "").strip()
    if not candidate:
        raise ValidationException("URL cannot be empty.")

    parsed = urlparse(candidate)
    if parsed.scheme.lower() != "https":
        raise ValidationException("Only https:// URLs are permitted for external inspiration sources.")

    if parsed.username or parsed.password:
        raise ValidationException("URLs containing embedded credentials are not allowed.")

    hostname = (parsed.hostname or "").strip().lower()
    if not hostname:
        raise ValidationException("URL must include a valid hostname.")

    if parsed.port not in (None, 443):
        raise ValidationException("Only standard HTTPS port 443 is permitted.")

    if hostname in ("localhost", "ip6-localhost", "metadata.google.internal") or hostname.endswith(".local"):
        raise ValidationException("Internal or local hostnames are blocked.")

    # Direct IP literal check
    try:
        if _is_blocked_ip(hostname):
            raise ValidationException("Private, loopback, or link-local IP addresses are blocked.")
    except ValueError:
        pass

    # DNS resolution check (ensures hostnames do not resolve to private/metadata IPs)
    try:
        addr_info = socket.getaddrinfo(hostname, 443, type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise ValidationException(f"Could not resolve hostname '{hostname}': {exc}") from exc

    if not addr_info:
        raise ValidationException(f"Hostname '{hostname}' returned no DNS addresses.")

    for entry in addr_info:
        sockaddr = entry[4]
        if not sockaddr:
            continue
        resolved_ip = str(sockaddr[0])
        try:
            if _is_blocked_ip(resolved_ip):
                raise ValidationException(
                    "Target hostname resolved to a restricted internal or metadata IP address."
                )
        except ValueError as exc:
            raise ValidationException(f"Invalid resolved address '{resolved_ip}'.") from exc

    return candidate


async def fetch_safe_url_bytes(
    url: str,
    max_bytes: int = 2_097_152,
    max_redirects: int = 3,
    truncate_on_limit: bool = False,
) -> Tuple[bytes, str, int]:
    """
    Fetches an external HTTPS URL with SSRF re-validation on every redirect hop,
    strict timeouts, and a hard payload byte limit.
    When truncate_on_limit=True, streams up to max_bytes safely without raising on larger pages.
    """
    current_url = validate_safe_external_url(url)
    timeout = httpx.Timeout(connect=3.0, read=7.0, write=5.0, pool=5.0)

    async with httpx.AsyncClient(
        timeout=timeout,
        headers=DEFAULT_FETCH_HEADERS,
        follow_redirects=False,
    ) as client:
        for _ in range(max_redirects + 1):
            if truncate_on_limit:
                async with client.stream("GET", current_url) as response:
                    if response.status_code in (301, 302, 303, 307, 308):
                        location = response.headers.get("location")
                        if not location:
                            return (
                                b"",
                                str(response.headers.get("content-type", "")),
                                response.status_code,
                            )
                        next_url = urljoin(current_url, location)
                        current_url = validate_safe_external_url(next_url)
                        continue

                    collected = bytearray()
                    async for chunk in response.aiter_bytes():
                        collected.extend(chunk)
                        if len(collected) >= max_bytes:
                            break
                    content_type = str(response.headers.get("content-type", ""))
                    return bytes(collected[:max_bytes]), content_type, response.status_code
            else:
                response = await client.get(current_url)

                if response.status_code in (301, 302, 303, 307, 308):
                    location = response.headers.get("location")
                    if not location:
                        return (
                            b"",
                            str(response.headers.get("content-type", "")),
                            response.status_code,
                        )
                    next_url = urljoin(current_url, location)
                    current_url = validate_safe_external_url(next_url)
                    continue

                content_length_hdr = response.headers.get("content-length")
                if content_length_hdr:
                    try:
                        if int(content_length_hdr) > max_bytes:
                            raise ValidationException(
                                f"External resource exceeds the {max_bytes // (1024 * 1024)} MB safety limit."
                            )
                    except ValueError:
                        pass

                body = response.content
                if len(body) > max_bytes:
                    raise ValidationException(
                        f"External resource exceeded the {max_bytes // (1024 * 1024)} MB safety limit."
                    )

                content_type = str(response.headers.get("content-type", ""))
                return body, content_type, response.status_code

    raise ValidationException(f"Too many redirects (max {max_redirects}) while fetching inspiration URL.")
