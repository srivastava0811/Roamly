from datetime import datetime
from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


TravelPaceType = Literal["relaxed", "balanced", "fast_paced"]
BudgetTierType = Literal["ultra_budget", "budget", "moderate", "upscale", "luxury"]


class UserPreferenceUpdateRequest(BaseModel):
    travel_styles: List[str] = Field(default_factory=list, max_length=20)
    interests: List[str] = Field(default_factory=list, max_length=30)
    preferred_activities: List[str] = Field(default_factory=list, max_length=30)
    accommodation_preferences: List[str] = Field(default_factory=list, max_length=20)
    transportation_preferences: List[str] = Field(default_factory=list, max_length=20)
    dietary_preferences: List[str] = Field(default_factory=list, max_length=20)
    travel_pace: TravelPaceType = Field(default="balanced")
    budget_tier: BudgetTierType = Field(default="moderate")
    accessibility_needs: List[str] = Field(default_factory=list, max_length=20)
    this_or_that_choices: Dict[str, str] = Field(default_factory=dict)
    notes: Optional[str] = Field(default=None, max_length=1000)
    preferred_currency: Optional[str] = Field(default=None, min_length=3, max_length=3)
    full_name: Optional[str] = Field(default=None, max_length=255)


class UserPreferenceResponse(BaseModel):
    id: str
    user_id: str
    travel_styles: List[str]
    interests: List[str]
    preferred_activities: List[str]
    accommodation_preferences: List[str]
    transportation_preferences: List[str]
    dietary_preferences: List[str]
    travel_pace: str
    budget_tier: str
    accessibility_needs: List[str]
    this_or_that_choices: Dict[str, str]
    notes: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class UserProfileResponse(BaseModel):
    id: str
    email: str
    full_name: Optional[str] = None
    avatar_url: Optional[str] = None
    preferred_currency: str
    locale: str
    onboarding_completed: bool
    preferences: Optional[UserPreferenceResponse] = None
    created_at: datetime
    updated_at: datetime
