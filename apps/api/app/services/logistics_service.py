from typing import Dict, List

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import EntityNotFoundException
from app.models.itinerary import AccommodationOption, TransportationOption
from app.models.trip import Trip
from app.schemas.budget import BudgetBreakdownSchema
from app.schemas.common import CoordinatesSchema, MoneySchema
from app.schemas.itinerary import (
    AccommodationOptionResponse,
    AccommodationSelectionResponse,
    TransportationOptionResponse,
    TransportationSelectionResponse,
)
from app.services.budget_service import BudgetService
from app.services.trip_service import TripService


class LogisticsService:
    """Manages trip accommodations, transportation options, selections, and holistic budget rollups."""

    def __init__(self, session: AsyncSession):
        self.session = session
        self.trip_service = TripService(session)

    @staticmethod
    def format_accommodation(model: AccommodationOption) -> AccommodationOptionResponse:
        meta = dict(model.provenance_metadata or {})
        raw_amenities = meta.get("amenities")
        amenities = (
            [str(item) for item in raw_amenities]
            if isinstance(raw_amenities, list)
            else []
        )
        booking_url = meta.get("booking_url")
        return AccommodationOptionResponse(
            id=model.id,
            trip_id=model.trip_id,
            name=model.name,
            type=model.type,
            check_in_date=model.check_in_date,
            check_out_date=model.check_out_date,
            address=model.address,
            coordinates=CoordinatesSchema(
                latitude=model.latitude,
                longitude=model.longitude,
            ),
            price_per_night=MoneySchema(amount=model.price_per_night, currency=model.currency),
            total_price=MoneySchema(amount=model.total_price, currency=model.currency),
            selected=bool(model.selected),
            rating=model.rating,
            amenities=amenities,
            booking_url=str(booking_url) if booking_url else None,
            provenance_metadata=meta,
            created_at=model.created_at,
            updated_at=model.updated_at,
        )

    @staticmethod
    def format_transportation(model: TransportationOption) -> TransportationOptionResponse:
        meta = dict(model.provenance_metadata or {})
        booking_url = meta.get("booking_url")
        return TransportationOptionResponse(
            id=model.id,
            trip_id=model.trip_id,
            mode=model.mode,
            departure_time=model.departure_time,
            arrival_time=model.arrival_time,
            origin_name=model.origin_name,
            destination_name=model.destination_name,
            carrier_or_provider=model.carrier_or_provider,
            estimated_cost=MoneySchema(
                amount=model.estimated_cost_amount, currency=model.currency
            ),
            selected=bool(model.selected),
            booking_url=str(booking_url) if booking_url else None,
            provenance_metadata=meta,
            created_at=model.created_at,
            updated_at=model.updated_at,
        )

    @staticmethod
    def _sort_accommodations(
        options: List[AccommodationOption],
    ) -> List[AccommodationOption]:
        return sorted(options, key=lambda o: (not bool(o.selected), o.total_price))

    @staticmethod
    def _sort_transportation(
        options: List[TransportationOption],
    ) -> List[TransportationOption]:
        return sorted(options, key=lambda o: (not bool(o.selected), o.estimated_cost_amount))

    @staticmethod
    def compute_trip_budget(trip: Trip) -> BudgetBreakdownSchema:
        category_estimates: Dict[str, float] = {}

        if trip.itinerary_days:
            for day in trip.itinerary_days:
                for act in day.activities:
                    if act.estimated_cost_amount is not None:
                        cat = act.category.lower()
                        if cat in ("flight", "transit", "train", "bus", "transportation", "drive"):
                            key = "transportation"
                        elif cat in ("hotel", "lodging", "stay", "hostel", "airbnb"):
                            key = "lodging"
                        elif cat in ("dining", "food", "restaurant", "cafe", "meal"):
                            key = "dining"
                        else:
                            key = "activities"
                        category_estimates[key] = (
                            category_estimates.get(key, 0.0) + act.estimated_cost_amount
                        )

        if trip.accommodation_options:
            for opt in trip.accommodation_options:
                if opt.selected:
                    category_estimates["lodging"] = (
                        category_estimates.get("lodging", 0.0) + opt.total_price
                    )

        if trip.transportation_options:
            for opt in trip.transportation_options:
                if opt.selected:
                    category_estimates["transportation"] = (
                        category_estimates.get("transportation", 0.0)
                        + opt.estimated_cost_amount
                    )

        return BudgetService.calculate_breakdown(
            trip_id=trip.id,
            currency=trip.total_budget_currency if trip.total_budget_currency else "USD",
            total_budget=trip.total_budget_amount if trip.total_budget_amount else 0.0,
            category_estimates=category_estimates,
        )

    async def list_accommodations(
        self, trip_id: str, user_id: str
    ) -> List[AccommodationOptionResponse]:
        trip = await self.trip_service.get_trip_model(trip_id, user_id)
        ordered = self._sort_accommodations(list(trip.accommodation_options or []))
        return [self.format_accommodation(opt) for opt in ordered]

    async def select_accommodation(
        self, trip_id: str, option_id: str, user_id: str
    ) -> AccommodationSelectionResponse:
        trip = await self.trip_service.get_trip_model(trip_id, user_id)
        options = list(trip.accommodation_options or [])
        target = next((opt for opt in options if opt.id == option_id), None)
        if target is None:
            raise EntityNotFoundException("AccommodationOption", option_id)

        for opt in options:
            opt.selected = opt.id == option_id
        await self.session.flush()

        ordered = self._sort_accommodations(options)
        return AccommodationSelectionResponse(
            selected_id=option_id,
            accommodations=[self.format_accommodation(opt) for opt in ordered],
            budget_breakdown=self.compute_trip_budget(trip),
        )

    async def list_transportation(
        self, trip_id: str, user_id: str
    ) -> List[TransportationOptionResponse]:
        trip = await self.trip_service.get_trip_model(trip_id, user_id)
        ordered = self._sort_transportation(list(trip.transportation_options or []))
        return [self.format_transportation(opt) for opt in ordered]

    async def select_transportation(
        self, trip_id: str, option_id: str, user_id: str
    ) -> TransportationSelectionResponse:
        trip = await self.trip_service.get_trip_model(trip_id, user_id)
        options = list(trip.transportation_options or [])
        target = next((opt for opt in options if opt.id == option_id), None)
        if target is None:
            raise EntityNotFoundException("TransportationOption", option_id)

        target_scope = str(
            (target.provenance_metadata or {}).get("travel_scope") or "arrival_departure"
        )
        for opt in options:
            opt_scope = str(
                (opt.provenance_metadata or {}).get("travel_scope") or "arrival_departure"
            )
            if opt_scope == target_scope:
                opt.selected = opt.id == option_id
        await self.session.flush()

        ordered = self._sort_transportation(options)
        return TransportationSelectionResponse(
            selected_id=option_id,
            transportation_options=[self.format_transportation(opt) for opt in ordered],
            budget_breakdown=self.compute_trip_budget(trip),
        )
