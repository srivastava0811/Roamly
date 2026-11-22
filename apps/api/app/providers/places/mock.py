from typing import List, Tuple, Dict
from app.providers.base import ProviderResult, ProviderProvenance, ProvenanceSource
from app.providers.places.base import BasePlacesProvider, PlaceItem, GeocodedLocation


WELL_KNOWN_CITIES: Dict[str, Tuple[float, float]] = {
    "paris": (48.8566, 2.3522),
    "tokyo": (35.6764, 139.6500),
    "kyoto": (35.0116, 135.7681),
    "osaka": (34.6937, 135.5023),
    "barcelona": (41.3874, 2.1686),
    "madrid": (40.4168, -3.7038),
    "rome": (41.9028, 12.4964),
    "milan": (45.4642, 9.1900),
    "london": (51.5072, -0.1276),
    "lisbon": (38.7223, -9.1393),
    "zurich": (47.3769, 8.5417),
    "interlaken": (46.6863, 7.8632),
    "oslo": (59.9139, 10.7522),
    "new york": (40.7128, -74.0060),
    "san francisco": (37.7749, -122.4194),
    "sydney": (-33.8688, 151.2093),
    "singapore": (1.3521, 103.8198),
    "bangkok": (13.7563, 100.5018),
}


class MockPlacesProvider(BasePlacesProvider):
    @staticmethod
    def _lookup_coords(city: str) -> Tuple[float, float]:
        return WELL_KNOWN_CITIES.get(city.strip().lower(), (48.8566, 2.3522))

    async def geocode_destination(self, city: str, country: str) -> ProviderResult[GeocodedLocation]:
        lat, lon = self._lookup_coords(city)
        return ProviderResult(
            data=GeocodedLocation(
                city=city,
                country=country,
                display_name=f"{city}, {country}",
                latitude=lat,
                longitude=lon,
                timezone="UTC",
            ),
            provenance=ProviderProvenance(
                source=ProvenanceSource.FIXTURE_MOCK,
                provider_name="MockPlacesProvider",
                confidence_score=0.9,
                is_live=False,
                notes="Offline deterministic city lookup fixture.",
            ),
        )

    async def search_places(self, query: str, city: str, limit: int = 10) -> ProviderResult[List[PlaceItem]]:
        base_lat, base_lon = self._lookup_coords(city)
        fixtures = [
            PlaceItem(
                id="place-mock-1",
                name=f"{city} Historic Old Town ({query})",
                category="culture",
                address=f"Central Plaza, {city}",
                latitude=round(base_lat + 0.002, 4),
                longitude=round(base_lon + 0.002, 4),
                rating=4.8,
            ),
            PlaceItem(
                id="place-mock-2",
                name=f"{city} National Art Gallery",
                category="sightseeing",
                address=f"Museum Way 12, {city}",
                latitude=round(base_lat + 0.006, 4),
                longitude=round(base_lon - 0.005, 4),
                rating=4.7,
            ),
            PlaceItem(
                id="place-mock-3",
                name=f"{city} Botanical Gardens & Promenade",
                category="outdoor_adventure",
                address=f"Greenway Ave, {city}",
                latitude=round(base_lat - 0.008, 4),
                longitude=round(base_lon + 0.004, 4),
                rating=4.6,
            ),
        ]
        return ProviderResult(
            data=fixtures[:limit],
            provenance=ProviderProvenance(
                source=ProvenanceSource.FIXTURE_MOCK,
                provider_name="MockPlacesProvider",
                confidence_score=0.9,
                is_live=False,
                notes="Offline development fixture. Real provider adapter can replace this when configured.",
            ),
        )
