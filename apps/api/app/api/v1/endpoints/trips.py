from typing import List, Dict, Any
from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.session import get_db
from app.core.security import get_current_user
from app.models.user import User
from app.services.logistics_service import LogisticsService
from app.services.trip_service import TripService
from app.schemas.common import ApiResponseEnvelope
from app.schemas.itinerary import (
    AccommodationOptionResponse,
    AccommodationSelectionResponse,
    TransportationOptionResponse,
    TransportationSelectionResponse,
)
from app.schemas.trip import TripCreateRequest, TripUpdateRequest, TripResponse
from app.schemas.budget import BudgetBreakdownSchema

router = APIRouter(prefix="/trips", tags=["Trips"])


@router.post("", response_model=ApiResponseEnvelope[TripResponse], status_code=status.HTTP_201_CREATED)
async def create_trip(
    request: TripCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = TripService(db)
    trip = await service.create_trip(request, creator_id=current_user.id)
    return ApiResponseEnvelope(data=trip)


@router.get("", response_model=ApiResponseEnvelope[List[TripResponse]])
async def list_trips(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = TripService(db)
    trips = await service.list_trips(user_id=current_user.id)
    return ApiResponseEnvelope(data=trips)


@router.get("/{trip_id}", response_model=ApiResponseEnvelope[TripResponse])
async def get_trip(
    trip_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = TripService(db)
    trip = await service.get_trip(trip_id, user_id=current_user.id)
    return ApiResponseEnvelope(data=trip)


@router.patch("/{trip_id}", response_model=ApiResponseEnvelope[TripResponse])
async def update_trip(
    trip_id: str,
    request: TripUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = TripService(db)
    trip = await service.update_trip(trip_id, user_id=current_user.id, req=request)
    return ApiResponseEnvelope(data=trip)


@router.delete("/{trip_id}", response_model=ApiResponseEnvelope[Dict[str, Any]])
async def delete_trip(
    trip_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = TripService(db)
    await service.delete_trip(trip_id, user_id=current_user.id)
    return ApiResponseEnvelope(data={"success": True, "id": trip_id})


@router.get("/{trip_id}/budget", response_model=ApiResponseEnvelope[BudgetBreakdownSchema])
async def get_trip_budget(
    trip_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = TripService(db)
    trip = await service.get_trip_model(trip_id, user_id=current_user.id)
    budget = LogisticsService.compute_trip_budget(trip)
    return ApiResponseEnvelope(data=budget)


@router.get(
    "/{trip_id}/accommodations",
    response_model=ApiResponseEnvelope[List[AccommodationOptionResponse]],
)
async def list_trip_accommodations(
    trip_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    items = await LogisticsService(db).list_accommodations(trip_id, user_id=current_user.id)
    return ApiResponseEnvelope(data=items)


@router.post(
    "/{trip_id}/accommodations/{option_id}/select",
    response_model=ApiResponseEnvelope[AccommodationSelectionResponse],
)
async def select_trip_accommodation(
    trip_id: str,
    option_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await LogisticsService(db).select_accommodation(
        trip_id, option_id, user_id=current_user.id
    )
    return ApiResponseEnvelope(data=result)


@router.get(
    "/{trip_id}/transportation",
    response_model=ApiResponseEnvelope[List[TransportationOptionResponse]],
)
async def list_trip_transportation(
    trip_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    items = await LogisticsService(db).list_transportation(trip_id, user_id=current_user.id)
    return ApiResponseEnvelope(data=items)


@router.post(
    "/{trip_id}/transportation/{option_id}/select",
    response_model=ApiResponseEnvelope[TransportationSelectionResponse],
)
async def select_trip_transportation(
    trip_id: str,
    option_id: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await LogisticsService(db).select_transportation(
        trip_id, option_id, user_id=current_user.id
    )
    return ApiResponseEnvelope(data=result)
