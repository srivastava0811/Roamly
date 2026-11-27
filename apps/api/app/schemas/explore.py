from typing import List, Optional
from pydantic import BaseModel, Field
from app.schemas.common import CoordinatesSchema, ProvenanceMetadataSchema


class DailyCostBreakdownSchema(BaseModel):
    lodging: int
    dining: int
    activities: int
    local_transit: int
    total_usd: int
    currency: str = "USD"


class CuratedDestinationSummarySchema(BaseModel):
    id: str
    slug: str
    name: str
    country: str
    region: str
    tagline: str
    description: str
    coordinates: CoordinatesSchema
    timezone: str
    collection_tags: List[str]
    interest_tags: List[str]
    budget_tier: str
    estimated_daily_cost_usd: int
    daily_cost_breakdown: DailyCostBreakdownSchema
    best_months: List[str]
    kid_friendly: bool
    suggested_days: int
    hero_image_url: str
    image_attribution: str
    cost_provenance: ProvenanceMetadataSchema
    is_saved: bool = False
    matched_interests: List[str] = Field(default_factory=list)
    preference_match_score: int = 0


class ExplorePlaceHighlightSchema(BaseModel):
    id: str
    name: str
    category: str
    address: str
    latitude: float
    longitude: float


class ExploreWeatherPreviewDaySchema(BaseModel):
    forecast_date: str
    temp_max_celsius: float
    temp_min_celsius: float
    weather_condition: str
    precipitation_probability: int
    is_estimate: bool = False


class CuratedDestinationDetailSchema(CuratedDestinationSummarySchema):
    highlights_pois: List[ExplorePlaceHighlightSchema] = Field(default_factory=list)
    pois_provenance: ProvenanceMetadataSchema
    weather_preview: List[ExploreWeatherPreviewDaySchema] = Field(default_factory=list)
    weather_provenance: ProvenanceMetadataSchema


class SaveDestinationRequest(BaseModel):
    notes: Optional[str] = Field(default=None, max_length=500)


class SavedDestinationStatusSchema(BaseModel):
    success: bool
    destination_slug: str
    is_saved: bool
