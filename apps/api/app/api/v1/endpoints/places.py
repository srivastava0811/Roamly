from typing import List
from fastapi import APIRouter, Depends, Query

from app.core.config import settings
from app.core.security import get_current_user
from app.models.user import User
from app.providers.places import (
    GeocodedLocation,
    MockPlacesProvider,
    NominatimPlacesProvider,
    PlaceItem,
)
from app.schemas.common import ApiResponseEnvelope

router = APIRouter(prefix="/places", tags=["Places"])


def _get_places_provider():
    if settings.provider_mode == "mock" or settings.roamly_env == "test":
        return MockPlacesProvider()
    return NominatimPlacesProvider()


@router.get("/geocode", response_model=ApiResponseEnvelope[GeocodedLocation])
async def geocode_destination(
    city: str = Query(..., min_length=1, max_length=120, description="Destination city name"),
    country: str = Query(..., min_length=1, max_length=100, description="Destination country name"),
    current_user: User = Depends(get_current_user),
):
    provider = _get_places_provider()
    result = await provider.geocode_destination(city=city, country=country)
    return ApiResponseEnvelope(data=result.data)


@router.get("/search", response_model=ApiResponseEnvelope[List[PlaceItem]])
async def search_places(
    query: str = Query(..., min_length=1, max_length=120, description="Search query (e.g. museums, cafes)"),
    city: str = Query(..., min_length=1, max_length=120, description="City context for search"),
    limit: int = Query(default=10, ge=1, le=50, description="Maximum number of results"),
    current_user: User = Depends(get_current_user),
):
    provider = _get_places_provider()
    result = await provider.search_places(query=query, city=city, limit=limit)
    return ApiResponseEnvelope(data=result.data)
