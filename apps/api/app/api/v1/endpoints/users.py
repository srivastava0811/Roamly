from typing import Optional
from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.common import ApiResponseEnvelope
from app.schemas.user import (
    UserPreferenceResponse,
    UserPreferenceUpdateRequest,
    UserProfileResponse,
)
from app.services.user_service import UserService

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=ApiResponseEnvelope[UserProfileResponse])
async def get_current_user_profile(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Returns the authenticated user's profile, onboarding state, and saved travel preferences."""
    service = UserService(db)
    profile = await service.get_profile(current_user)
    return ApiResponseEnvelope(data=profile)


@router.get("/me/preferences", response_model=ApiResponseEnvelope[Optional[UserPreferenceResponse]])
async def get_my_preferences(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Returns the authenticated user's persisted travel preferences, if configured."""
    service = UserService(db)
    prefs = await service.get_preferences(current_user.id)
    return ApiResponseEnvelope(data=prefs)


@router.put("/me/preferences", response_model=ApiResponseEnvelope[UserProfileResponse])
async def update_my_preferences(
    request: UserPreferenceUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Persists user 'This or That' onboarding preferences and marks onboarding as completed."""
    service = UserService(db)
    profile = await service.upsert_preferences(current_user, request)
    return ApiResponseEnvelope(data=profile)


@router.post("/me/onboarding/skip", response_model=ApiResponseEnvelope[UserProfileResponse])
async def skip_user_onboarding(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Marks onboarding as completed with neutral default preferences."""
    service = UserService(db)
    profile = await service.skip_onboarding(current_user)
    return ApiResponseEnvelope(data=profile)
