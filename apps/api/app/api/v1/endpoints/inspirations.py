from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import get_current_user
from app.db.session import get_db
from app.models.user import User
from app.schemas.common import ApiResponseEnvelope
from app.schemas.inspiration import (
    AnalyzeInspirationUrlRequest,
    ApplyFindingToTripRequest,
    ApplyFindingToTripResponse,
    BatchApplyFindingsRequest,
    BatchApplyFindingsResponse,
    InspirationFindingResponse,
    InspirationQuotaResponse,
    InspirationSourceResponse,
    UpdateInspirationFindingRequest,
    UploadInspirationMediaRequest,
)
from app.services.inspiration_service import InspirationAnalysisService

router = APIRouter(prefix="/inspirations", tags=["Inspirations"])


@router.get("/quota", response_model=ApiResponseEnvelope[InspirationQuotaResponse])
async def get_inspiration_quota(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Returns daily inspiration analysis usage and remaining quotas for the authenticated user."""
    service = InspirationAnalysisService(db)
    quota = await service.get_quota_status(current_user.id)
    return ApiResponseEnvelope(data=quota)


@router.get("", response_model=ApiResponseEnvelope[List[InspirationSourceResponse]])
async def list_inspirations(
    trip_id: Optional[str] = Query(default=None, description="Optional trip ID filter"),
    approval_status: Optional[str] = Query(
        default=None, description="Optional finding approval_status filter"
    ),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Lists inspiration sources and extracted place findings owned by the authenticated user."""
    service = InspirationAnalysisService(db)
    items = await service.list_sources(
        user_id=current_user.id,
        trip_id=trip_id,
        approval_status=approval_status,
    )
    return ApiResponseEnvelope(data=items)


@router.post(
    "/analyze",
    response_model=ApiResponseEnvelope[InspirationSourceResponse],
    status_code=status.HTTP_201_CREATED,
)
async def analyze_inspiration_url(
    request: AnalyzeInspirationUrlRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Analyzes a travel inspiration URL or pasted notes using metadata-first extraction + geo-verification."""
    service = InspirationAnalysisService(db)
    result = await service.analyze_url_or_text(user_id=current_user.id, req=request)
    return ApiResponseEnvelope(data=result)


@router.post(
    "/upload",
    response_model=ApiResponseEnvelope[InspirationSourceResponse],
    status_code=status.HTTP_201_CREATED,
)
async def upload_inspiration_media(
    request: UploadInspirationMediaRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Validates and analyzes an authorized user-uploaded travel image or short MP4 clip."""
    service = InspirationAnalysisService(db)
    result = await service.analyze_uploaded_media(user_id=current_user.id, req=request)
    return ApiResponseEnvelope(data=result)


@router.patch(
    "/findings/{finding_id}",
    response_model=ApiResponseEnvelope[InspirationFindingResponse],
)
async def update_inspiration_finding_status(
    finding_id: str,
    request: UpdateInspirationFindingRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Approves, saves for later, rejects, or links an extracted inspiration finding."""
    service = InspirationAnalysisService(db)
    updated = await service.update_finding_status(
        finding_id=finding_id,
        user_id=current_user.id,
        req=request,
    )
    return ApiResponseEnvelope(data=updated)


@router.post(
    "/findings/{finding_id}/apply-to-trip",
    response_model=ApiResponseEnvelope[ApplyFindingToTripResponse],
)
async def apply_finding_to_trip(
    finding_id: str,
    request: ApplyFindingToTripRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Approves a finding and pins it as a user-approved Activity inside a Trip itinerary."""
    service = InspirationAnalysisService(db)
    applied = await service.apply_finding_to_trip(
        finding_id=finding_id,
        user_id=current_user.id,
        req=request,
    )
    return ApiResponseEnvelope(data=applied)


@router.post(
    "/apply-batch",
    response_model=ApiResponseEnvelope[BatchApplyFindingsResponse],
)
async def apply_findings_batch_to_trip(
    request: BatchApplyFindingsRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Approves and schedules a batch of selected inspiration findings evenly across a Trip itinerary."""
    service = InspirationAnalysisService(db)
    result = await service.apply_findings_batch(
        user_id=current_user.id,
        req=request,
    )
    return ApiResponseEnvelope(data=result)


@router.delete("/{source_id}", response_model=ApiResponseEnvelope[Dict[str, Any]])
async def delete_inspiration_source(
    source_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Deletes an inspiration source and its associated candidate findings."""
    service = InspirationAnalysisService(db)
    await service.delete_source(source_id=source_id, user_id=current_user.id)
    return ApiResponseEnvelope(data={"success": True, "id": source_id})
