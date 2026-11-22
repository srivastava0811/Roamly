import uuid
from typing import List, Optional, Tuple
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.trip import Trip, Destination, TripRevision
from app.repositories.trip_repository import TripRepository
from app.schemas.trip import (
    TripCreateRequest,
    TripUpdateRequest,
    TripResponse,
    DestinationSchema,
    OriginLocationSchema,
)
from app.schemas.common import MoneySchema, CoordinatesSchema
from app.core.config import settings
from app.core.exceptions import EntityNotFoundException, ValidationException, ForbiddenException
from app.providers.places import MockPlacesProvider, NominatimPlacesProvider


class TripService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.repo = TripRepository(session)

    @staticmethod
    def _get_places_provider():
        use_mock = settings.provider_mode == "mock" or settings.roamly_env == "test"
        return MockPlacesProvider() if use_mock else NominatimPlacesProvider()

    @staticmethod
    def _normalize_and_validate_children(
        party_size: int,
        children_count: int,
        children_ages: List[int],
    ) -> Tuple[int, List[int]]:
        for age in children_ages:
            if age < 0 or age > 17:
                raise ValidationException("Each child age must be between 0 and 17.")

        resolved_count = children_count if children_count > 0 else len(children_ages)
        if resolved_count > party_size:
            raise ValidationException("children_count cannot exceed total party_size.")
        if children_ages and resolved_count > 0 and len(children_ages) != resolved_count:
            if len(children_ages) > resolved_count:
                raise ValidationException("children_ages count cannot exceed children_count.")

        return resolved_count, list(children_ages)

    async def _resolve_origin_coordinates(
        self,
        origin_city: Optional[str],
        origin_country: Optional[str],
    ) -> Tuple[Optional[str], Optional[str], Optional[float], Optional[float]]:
        clean_city = origin_city.strip() if isinstance(origin_city, str) and origin_city.strip() else None
        clean_country = (
            origin_country.strip() if isinstance(origin_country, str) and origin_country.strip() else None
        )
        if not clean_city:
            return None, None, None, None

        places_provider = self._get_places_provider()
        geo_res = await places_provider.geocode_destination(clean_city, clean_country or "")
        geo = geo_res.data
        resolved_country = clean_country or (geo.country if geo.country else None)
        return clean_city, resolved_country, geo.latitude, geo.longitude

    async def create_trip(self, req: TripCreateRequest, creator_id: str) -> TripResponse:
        if req.start_date > req.end_date:
            raise ValidationException("Trip start_date must be before or equal to end_date.")

        children_count, children_ages = self._normalize_and_validate_children(
            party_size=req.party_size,
            children_count=req.children_count,
            children_ages=req.children_ages,
        )

        places_provider = self._get_places_provider()
        geo_res = await places_provider.geocode_destination(req.destination_city, req.destination_country)
        geo = geo_res.data

        origin_city, origin_country, origin_lat, origin_lon = await self._resolve_origin_coordinates(
            req.origin_city,
            req.origin_country,
        )

        destination_id = str(uuid.uuid4())
        dest = Destination(
            id=destination_id,
            name=req.destination_city,
            country=req.destination_country,
            region=None,
            latitude=geo.latitude,
            longitude=geo.longitude,
            timezone=geo.timezone,
            description=f"Destination {req.destination_city}, {req.destination_country}",
        )
        self.session.add(dest)

        trip_id = str(uuid.uuid4())
        revision_id = str(uuid.uuid4())

        trip = Trip(
            id=trip_id,
            title=req.title,
            description=req.description,
            creator_id=creator_id,
            status="draft",
            start_date=req.start_date,
            end_date=req.end_date,
            destination_id=destination_id,
            origin_city=origin_city,
            origin_country=origin_country,
            origin_latitude=origin_lat,
            origin_longitude=origin_lon,
            party_size=req.party_size,
            children_count=children_count,
            children_ages=children_ages,
            flexible_dates=req.flexible_dates,
            trip_preferences=dict(req.trip_preferences or {}),
            total_budget_amount=req.total_budget,
            total_budget_currency=req.currency,
            current_revision_id=revision_id,
        )
        self.session.add(trip)

        initial_revision = TripRevision(
            id=revision_id,
            trip_id=trip_id,
            revision_number=1,
            change_summary="Initial trip creation",
            trigger_source="user_edit",
            snapshot_data={
                "title": req.title,
                "origin_city": origin_city,
                "city": req.destination_city,
                "country": req.destination_country,
                "party_size": req.party_size,
                "children_count": children_count,
                "children_ages": children_ages,
                "total_budget": req.total_budget,
            },
            created_by=creator_id,
        )
        self.session.add(initial_revision)
        await self.session.flush()

        return self._format_trip_response(trip, dest)

    async def get_trip_model(self, trip_id: str, user_id: str) -> Trip:
        """Fetches raw Trip model and validates resource-level authorization."""
        trip = await self.repo.get_with_details(trip_id)
        if not trip:
            raise EntityNotFoundException("Trip", trip_id)
        if trip.creator_id != user_id:
            raise ForbiddenException("You do not have permission to access this trip.")
        return trip

    async def get_trip(self, trip_id: str, user_id: str) -> TripResponse:
        trip = await self.get_trip_model(trip_id, user_id)
        return self._format_trip_response(trip, trip.destination)

    async def list_trips(self, user_id: str) -> List[TripResponse]:
        trips = await self.repo.list_by_creator(user_id)
        return [self._format_trip_response(t, t.destination) for t in trips]

    async def update_trip(self, trip_id: str, user_id: str, req: TripUpdateRequest) -> TripResponse:
        trip = await self.get_trip_model(trip_id, user_id)

        if req.start_date is not None and req.end_date is not None:
            if req.start_date > req.end_date:
                raise ValidationException("Trip start_date must be before or equal to end_date.")
            trip.start_date = req.start_date
            trip.end_date = req.end_date
        elif req.start_date is not None:
            if req.start_date > trip.end_date:
                raise ValidationException("Trip start_date cannot be after existing end_date.")
            trip.start_date = req.start_date
        elif req.end_date is not None:
            if req.end_date < trip.start_date:
                raise ValidationException("Trip end_date cannot be before existing start_date.")
            trip.end_date = req.end_date

        next_party_size = req.party_size if req.party_size is not None else trip.party_size
        next_children_count = (
            req.children_count if req.children_count is not None else trip.children_count
        )
        next_children_ages = (
            req.children_ages if req.children_ages is not None else list(trip.children_ages or [])
        )
        # If children_count was explicitly zeroed without specifying ages, clear stored ages
        if req.children_count == 0 and req.children_ages is None:
            next_children_ages = []

        validated_count, validated_ages = self._normalize_and_validate_children(
            party_size=next_party_size,
            children_count=next_children_count,
            children_ages=next_children_ages,
        )
        trip.party_size = next_party_size
        trip.children_count = validated_count
        trip.children_ages = validated_ages

        if req.origin_city is not None or req.origin_country is not None:
            candidate_city = req.origin_city if req.origin_city is not None else trip.origin_city
            candidate_country = (
                req.origin_country if req.origin_country is not None else trip.origin_country
            )
            origin_city, origin_country, origin_lat, origin_lon = await self._resolve_origin_coordinates(
                candidate_city,
                candidate_country,
            )
            trip.origin_city = origin_city
            trip.origin_country = origin_country
            trip.origin_latitude = origin_lat
            trip.origin_longitude = origin_lon

        if req.title is not None:
            trip.title = req.title
        if req.description is not None:
            trip.description = req.description
        if req.flexible_dates is not None:
            trip.flexible_dates = req.flexible_dates
        if req.trip_preferences is not None:
            trip.trip_preferences = dict(req.trip_preferences)
        if req.total_budget is not None:
            trip.total_budget_amount = req.total_budget

        # Append revision
        new_revision_id = str(uuid.uuid4())
        rev_num = len(trip.revisions) + 1 if trip.revisions else 2
        revision = TripRevision(
            id=new_revision_id,
            trip_id=trip.id,
            revision_number=rev_num,
            change_summary="User updated trip details",
            trigger_source="user_edit",
            snapshot_data={
                "title": trip.title,
                "origin_city": trip.origin_city,
                "start_date": str(trip.start_date),
                "end_date": str(trip.end_date),
                "party_size": trip.party_size,
                "children_count": trip.children_count,
                "children_ages": trip.children_ages,
                "total_budget": trip.total_budget_amount,
            },
            created_by=user_id,
        )
        self.session.add(revision)
        trip.current_revision_id = new_revision_id

        await self.session.flush()
        return self._format_trip_response(trip, trip.destination)

    async def delete_trip(self, trip_id: str, user_id: str) -> None:
        trip = await self.get_trip_model(trip_id, user_id)
        await self.session.delete(trip)
        await self.session.flush()

    @staticmethod
    def _format_trip_response(trip: Trip, dest: Destination) -> TripResponse:
        budget = None
        if trip.total_budget_amount is not None:
            budget = MoneySchema(
                amount=trip.total_budget_amount,
                currency=trip.total_budget_currency,
            )

        origin = None
        if trip.origin_city:
            origin_coords = None
            if trip.origin_latitude is not None and trip.origin_longitude is not None:
                origin_coords = CoordinatesSchema(
                    latitude=trip.origin_latitude,
                    longitude=trip.origin_longitude,
                )
            origin = OriginLocationSchema(
                city=trip.origin_city,
                country=trip.origin_country,
                coordinates=origin_coords,
            )

        return TripResponse(
            id=trip.id,
            title=trip.title,
            description=trip.description,
            creator_id=trip.creator_id,
            status=trip.status,
            start_date=trip.start_date,
            end_date=trip.end_date,
            destination=DestinationSchema(
                id=dest.id,
                name=dest.name,
                country=dest.country,
                region=dest.region,
                coordinates=CoordinatesSchema(
                    latitude=dest.latitude,
                    longitude=dest.longitude,
                ),
                timezone=dest.timezone,
                description=dest.description,
            ),
            origin=origin,
            party_size=trip.party_size,
            children_count=trip.children_count,
            children_ages=list(trip.children_ages or []),
            flexible_dates=trip.flexible_dates,
            trip_preferences=dict(trip.trip_preferences or {}),
            total_budget=budget,
            current_revision_id=trip.current_revision_id,
            created_at=trip.created_at,
            updated_at=trip.updated_at,
        )
