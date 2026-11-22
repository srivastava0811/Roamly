import asyncio
import time
import weakref
from typing import Dict, List, Tuple
import httpx

from app.core.logging import logger
from app.providers.base import ProviderResult, ProviderProvenance, ProvenanceSource
from app.providers.places.base import BasePlacesProvider, PlaceItem, GeocodedLocation
from app.providers.places.mock import MockPlacesProvider


class NominatimPlacesProvider(BasePlacesProvider):
    """
    Free geocoding and POI search provider backed by OpenStreetMap Nominatim API.
    Enforces OpenStreetMap's strict 1 request/second rate limit and maintains a
    bounded in-memory TTL cache to prevent duplicate lookups.
    """

    BASE_URL = "https://nominatim.openstreetmap.org/search"
    HEADERS = {
        "User-Agent": "RoamlyTravelOS/0.1.0 (https://github.com/srivastava0811/Roamly)",
        "Accept-Language": "en",
    }

    MIN_REQUEST_INTERVAL_SECONDS: float = 1.0
    CACHE_TTL_SECONDS: float = 86400.0
    MAX_CACHE_ENTRIES: int = 500

    _loop_locks: "weakref.WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Lock]" = (
        weakref.WeakKeyDictionary()
    )
    _last_request_monotonic: float = 0.0
    _geocode_cache: Dict[Tuple[str, str], Tuple[float, GeocodedLocation]] = {}
    _search_cache: Dict[Tuple[str, str, int], Tuple[float, List[PlaceItem]]] = {}

    @classmethod
    def _get_loop_lock(cls) -> asyncio.Lock:
        loop = asyncio.get_running_loop()
        lock = cls._loop_locks.get(loop)
        if lock is None:
            lock = asyncio.Lock()
            cls._loop_locks[loop] = lock
        return lock

    @classmethod
    def clear_cache(cls) -> None:
        """Clears cached Nominatim results and resets rate-limit timing (for tests)."""
        cls._geocode_cache.clear()
        cls._search_cache.clear()
        cls._last_request_monotonic = 0.0

    @classmethod
    def _get_cached_geocode(cls, city: str, country: str) -> GeocodedLocation | None:
        key = (city.strip().lower(), country.strip().lower())
        entry = cls._geocode_cache.get(key)
        if entry is None:
            return None
        cached_at, location = entry
        if (time.monotonic() - cached_at) > cls.CACHE_TTL_SECONDS:
            cls._geocode_cache.pop(key, None)
            return None
        return location

    @classmethod
    def _set_cached_geocode(cls, city: str, country: str, location: GeocodedLocation) -> None:
        key = (city.strip().lower(), country.strip().lower())
        if len(cls._geocode_cache) >= cls.MAX_CACHE_ENTRIES and key not in cls._geocode_cache:
            oldest_key = next(iter(cls._geocode_cache))
            cls._geocode_cache.pop(oldest_key, None)
        cls._geocode_cache[key] = (time.monotonic(), location)

    @classmethod
    def _get_cached_search(cls, query: str, city: str, limit: int) -> List[PlaceItem] | None:
        key = (query.strip().lower(), city.strip().lower(), limit)
        entry = cls._search_cache.get(key)
        if entry is None:
            return None
        cached_at, places = entry
        if (time.monotonic() - cached_at) > cls.CACHE_TTL_SECONDS:
            cls._search_cache.pop(key, None)
            return None
        return places

    @classmethod
    def _set_cached_search(cls, query: str, city: str, limit: int, places: List[PlaceItem]) -> None:
        key = (query.strip().lower(), city.strip().lower(), limit)
        if len(cls._search_cache) >= cls.MAX_CACHE_ENTRIES and key not in cls._search_cache:
            oldest_key = next(iter(cls._search_cache))
            cls._search_cache.pop(oldest_key, None)
        cls._search_cache[key] = (time.monotonic(), places)

    @classmethod
    async def _throttled_get(
        cls, params: Dict[str, str | int]
    ) -> object:
        """Executes a single rate-limited GET request against Nominatim."""
        lock = cls._get_loop_lock()
        async with lock:
            now = time.monotonic()
            if cls._last_request_monotonic > 0.0:
                elapsed = now - cls._last_request_monotonic
                if elapsed < cls.MIN_REQUEST_INTERVAL_SECONDS:
                    await asyncio.sleep(cls.MIN_REQUEST_INTERVAL_SECONDS - elapsed)

            cls._last_request_monotonic = time.monotonic()
            async with httpx.AsyncClient(timeout=10.0, headers=cls.HEADERS) as client:
                response = await client.get(cls.BASE_URL, params=params)
                response.raise_for_status()
                return response.json()

    async def geocode_destination(self, city: str, country: str) -> ProviderResult[GeocodedLocation]:
        cached = self._get_cached_geocode(city, country)
        if cached is not None:
            return ProviderResult(
                data=cached,
                provenance=ProviderProvenance(
                    source=ProvenanceSource.CACHED_PROVIDER,
                    provider_name="NominatimPlacesProvider",
                    confidence_score=0.95,
                    is_live=False,
                    notes="Served from Roamly Nominatim TTL cache",
                ),
            )

        query_text = f"{city}, {country}".strip(", ")
        params: Dict[str, str | int] = {
            "q": query_text,
            "format": "jsonv2",
            "limit": 1,
            "addressdetails": 1,
        }
        try:
            results = await self._throttled_get(params)

            if isinstance(results, list) and len(results) > 0:
                top = results[0]
                address = top.get("address") if isinstance(top.get("address"), dict) else {}
                resolved_country = country or str(address.get("country") or "")
                location = GeocodedLocation(
                    city=city,
                    country=resolved_country,
                    display_name=str(top.get("display_name") or query_text),
                    latitude=float(top["lat"]),
                    longitude=float(top["lon"]),
                    timezone="UTC",
                )
                self._set_cached_geocode(city, country, location)
                return ProviderResult(
                    data=location,
                    provenance=ProviderProvenance(
                        source=ProvenanceSource.LIVE_PROVIDER,
                        provider_name="NominatimPlacesProvider",
                        confidence_score=0.95,
                        is_live=True,
                        notes="Resolved via OpenStreetMap Nominatim API",
                    ),
                )
        except Exception as exc:
            logger.warning(f"Nominatim geocoding failed for '{query_text}' ({exc}); using fallback.")

        return await MockPlacesProvider().geocode_destination(city, country)

    async def search_places(self, query: str, city: str, limit: int = 10) -> ProviderResult[List[PlaceItem]]:
        bounded_limit = max(1, min(limit, 50))
        cached = self._get_cached_search(query, city, bounded_limit)
        if cached is not None:
            return ProviderResult(
                data=cached,
                provenance=ProviderProvenance(
                    source=ProvenanceSource.CACHED_PROVIDER,
                    provider_name="NominatimPlacesProvider",
                    confidence_score=0.92,
                    is_live=False,
                    notes="Served from Roamly Nominatim TTL cache",
                ),
            )

        params: Dict[str, str | int] = {
            "q": f"{query} in {city}",
            "format": "jsonv2",
            "limit": bounded_limit,
            "addressdetails": 1,
        }
        try:
            results = await self._throttled_get(params)

            places: List[PlaceItem] = []
            if isinstance(results, list):
                for idx, item in enumerate(results[:bounded_limit]):
                    display_name = str(item.get("display_name") or f"{query}, {city}")
                    short_name = str(item.get("name") or display_name.split(",")[0]).strip()
                    category = str(item.get("type") or item.get("category") or "sightseeing")
                    places.append(
                        PlaceItem(
                            id=str(item.get("place_id") or f"nominatim-{idx}"),
                            name=short_name[:200],
                            category=category[:50],
                            address=display_name[:255],
                            latitude=float(item["lat"]),
                            longitude=float(item["lon"]),
                            rating=None,
                        )
                    )

            if places:
                self._set_cached_search(query, city, bounded_limit, places)
                return ProviderResult(
                    data=places,
                    provenance=ProviderProvenance(
                        source=ProvenanceSource.LIVE_PROVIDER,
                        provider_name="NominatimPlacesProvider",
                        confidence_score=0.92,
                        is_live=True,
                        notes="Searched via OpenStreetMap Nominatim API",
                    ),
                )
        except Exception as exc:
            logger.warning(f"Nominatim place search failed for '{query} in {city}' ({exc}); using fallback.")

        return await MockPlacesProvider().search_places(query=query, city=city, limit=bounded_limit)
