from typing import Any, Dict, List, Optional
from datetime import date, datetime
from pydantic import BaseModel, Field
from app.schemas.common import CoordinatesSchema, MoneySchema


class DestinationSchema(BaseModel):
    id: str
    name: str
    country: str
    region: Optional[str] = None
    coordinates: CoordinatesSchema
    timezone: str = "UTC"
    description: Optional[str] = None


class OriginLocationSchema(BaseModel):
    city: str
    country: Optional[str] = None
    coordinates: Optional[CoordinatesSchema] = None


class TripCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    description: Optional[str] = Field(None, max_length=1000)
    start_date: date
    end_date: date
    destination_city: str
    destination_country: str
    origin_city: Optional[str] = Field(default=None, max_length=120)
    origin_country: Optional[str] = Field(default=None, max_length=100)
    party_size: int = Field(default=1, ge=1, le=50)
    children_count: int = Field(default=0, ge=0, le=20)
    children_ages: List[int] = Field(default_factory=list, max_length=20)
    flexible_dates: Optional[Dict[str, Any]] = None
    trip_preferences: Dict[str, Any] = Field(default_factory=dict)
    currency: str = Field(default="USD", min_length=3, max_length=3)
    total_budget: Optional[float] = Field(default=None, ge=0)


class TripUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=120)
    description: Optional[str] = None
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    origin_city: Optional[str] = Field(default=None, max_length=120)
    origin_country: Optional[str] = Field(default=None, max_length=100)
    party_size: Optional[int] = Field(None, ge=1, le=50)
    children_count: Optional[int] = Field(default=None, ge=0, le=20)
    children_ages: Optional[List[int]] = Field(default=None, max_length=20)
    flexible_dates: Optional[Dict[str, Any]] = None
    trip_preferences: Optional[Dict[str, Any]] = None
    total_budget: Optional[float] = Field(None, ge=0)


class TripResponse(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    creator_id: str
    status: str
    start_date: date
    end_date: date
    destination: DestinationSchema
    origin: Optional[OriginLocationSchema] = None
    party_size: int
    children_count: int = 0
    children_ages: List[int] = Field(default_factory=list)
    flexible_dates: Optional[Dict[str, Any]] = None
    trip_preferences: Dict[str, Any] = Field(default_factory=dict)
    total_budget: Optional[MoneySchema] = None
    current_revision_id: str
    created_at: datetime
    updated_at: datetime
