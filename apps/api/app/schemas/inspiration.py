from datetime import datetime
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


ApprovalStatusType = Literal["pending", "approved", "saved_for_later", "rejected"]


class AnalyzeInspirationUrlRequest(BaseModel):
    url: Optional[str] = Field(default=None, max_length=2048)
    user_caption: Optional[str] = Field(default=None, max_length=10000)
    trip_id: Optional[str] = Field(default=None, max_length=36)
    city_hint: Optional[str] = Field(default=None, max_length=120)


class UploadInspirationMediaRequest(BaseModel):
    filename: str = Field(..., min_length=1, max_length=255)
    mime_type: str = Field(..., min_length=3, max_length=100)
    base64_data: str = Field(..., min_length=4)
    user_notes: Optional[str] = Field(default=None, max_length=2000)
    trip_id: Optional[str] = Field(default=None, max_length=36)
    city_hint: Optional[str] = Field(default=None, max_length=120)


class UpdateInspirationFindingRequest(BaseModel):
    approval_status: ApprovalStatusType
    trip_id: Optional[str] = Field(default=None, max_length=36)


class ApplyFindingToTripRequest(BaseModel):
    trip_id: str = Field(..., min_length=1, max_length=36)
    day_number: Optional[int] = Field(default=None, ge=1, le=365)


class InspirationFindingResponse(BaseModel):
    id: str
    source_id: str
    trip_id: Optional[str] = None
    user_id: str
    category: str
    name: str
    city_hint: Optional[str] = None
    country_hint: Optional[str] = None
    description: Optional[str] = None
    source_evidence: str
    confidence_score: float
    estimated_cost_tier: Optional[str] = None
    geo_verified: bool
    verification_status: str
    verified_address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    approval_status: str
    pinned_activity_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class InspirationSourceResponse(BaseModel):
    id: str
    user_id: str
    trip_id: Optional[str] = None
    source_type: str
    source_url: Optional[str] = None
    title: Optional[str] = None
    author_or_publisher: Optional[str] = None
    thumbnail_url: Optional[str] = None
    extraction_status: str
    extraction_mode: str
    extracted_summary: Optional[str] = None
    uncertainty_notes: Optional[str] = None
    model_identifier: Optional[str] = None
    prompt_tokens: int = 0
    completion_tokens: int = 0
    estimated_cost_usd: float = 0.0
    cache_hit: bool = False
    findings: List[InspirationFindingResponse] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class InspirationQuotaResponse(BaseModel):
    url_analyses_used_today: int
    url_analyses_limit_per_day: int
    upload_analyses_used_today: int
    upload_analyses_limit_per_day: int


class ApplyFindingToTripResponse(BaseModel):
    finding: InspirationFindingResponse
    activity_id: str
    itinerary_day_id: str
    day_number: int


class BatchApplyFindingsRequest(BaseModel):
    trip_id: str = Field(..., min_length=1, max_length=36)
    finding_ids: List[str] = Field(..., min_length=1, max_length=30)
    day_assignments: Dict[str, int] = Field(default_factory=dict)


class BatchApplyFindingsResponse(BaseModel):
    applied: List[ApplyFindingToTripResponse] = Field(default_factory=list)
    total_applied: int = 0
