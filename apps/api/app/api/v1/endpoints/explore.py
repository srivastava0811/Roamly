from typing import List, Optional
from fastapi import APIRouter, Body, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user, get_current_user_optional
from app.db.session import get_db
from app.models.user import User
from app.schemas.common import ApiResponseEnvelope
from app.schemas.explore import (
    CuratedDestinationDetailSchema,
    CuratedDestinationSummarySchema,
    SaveDestinationRequest,
    SavedDestinationStatusSchema,
)
from app.services.explore_service import ExploreService

router = APIRouter(prefix="/explore", tags=["Explore"])


@router.get("/destinations", response_model=ApiResponseEnvelope[List[CuratedDestinationSummarySchema]])
async def list_explore_destinations(
    budget_tier: Optional[str] = Query(default=None, description="budget | moderate | upscale"),
    interest: Optional[str] = Query(default=None, description="Interest tag filter"),
    collection: Optional[str] = Query(default=None, description="Curated collection tag"),
    region: Optional[str] = Query(default=None, description="Geographic region filter"),
    kid_friendly: Optional[bool] = Query(default=None, description="Family/kid-friendly filter"),
    search: Optional[str] = Query(default=None, description="Optional city/country keyword"),
    match_my_preferences: bool = Query(default=False, description="Sort by onboarding preference match"),
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    """Returns curated destination collections with honest daily estimates and preference match scoring."""
    service = ExploreService(db)
    destinations = await service.list_destinations(
        user_id=current_user.id if current_user else None,
        budget_tier=budget_tier,
        interest=interest,
        collection=collection,
        region=region,
        kid_friendly=kid_friendly,
        search=search,
        match_my_preferences=match_my_preferences,
    )
    return ApiResponseEnvelope(data=destinations)


@router.get("/destinations/{slug}", response_model=ApiResponseEnvelope[CuratedDestinationDetailSchema])
async def get_explore_destination_detail(
    slug: str,
    current_user: Optional[User] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    """Returns full curated destination guide with POI highlights and 5-day weather preview."""
    service = ExploreService(db)
    detail = await service.get_destination_detail(
        slug=slug,
        user_id=current_user.id if current_user else None,
    )
    return ApiResponseEnvelope(data=detail)


@router.get("/saved", response_model=ApiResponseEnvelope[List[CuratedDestinationSummarySchema]])
async def list_saved_destinations(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Lists destinations bookmarked by the authenticated user."""
    service = ExploreService(db)
    saved = await service.list_saved_destinations(current_user.id)
    return ApiResponseEnvelope(data=saved)


@router.post(
    "/saved/{slug}",
    response_model=ApiResponseEnvelope[SavedDestinationStatusSchema],
    status_code=status.HTTP_201_CREATED,
)
async def save_destination(
    slug: str,
    request: Optional[SaveDestinationRequest] = Body(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Bookmarks a curated destination for the authenticated user."""
    service = ExploreService(db)
    result = await service.save_destination(
        user_id=current_user.id,
        slug=slug,
        notes=request.notes if request else None,
    )
    return ApiResponseEnvelope(data=result)


@router.delete("/saved/{slug}", response_model=ApiResponseEnvelope[SavedDestinationStatusSchema])
async def unsave_destination(
    slug: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Removes a destination bookmark for the authenticated user."""
    service = ExploreService(db)
    result = await service.unsave_destination(
        user_id=current_user.id,
        slug=slug,
    )
    return ApiResponseEnvelope(data=result)
