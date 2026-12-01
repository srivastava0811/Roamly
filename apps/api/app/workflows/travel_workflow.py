import uuid
import re
from datetime import date, datetime, timedelta, timezone
from typing import Dict, Any, List, Optional, Tuple

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.agents.accommodation_agent import AccommodationAgent
from app.agents.base import AgentRole
from app.agents.destination_agent import DestinationDiscoveryAgent
from app.agents.itinerary_agent import ItineraryPlannerAgent
from app.agents.transport_agent import TransportationAgent
from app.agents.weather_agent import WeatherWardrobeAgent
from app.core.exceptions import ValidationException
from app.core.logging import logger
from app.events.publisher import event_publisher
from app.models.agent import AgentEvent, AgentRun
from app.models.inspiration import InspirationFinding
from app.models.itinerary import (
    AccommodationOption,
    Activity,
    ItineraryDay,
    TransportationOption,
)
from app.models.trip import Trip, TripRevision
from app.schemas.agent import (
    AgentEventSchema,
    TripPlanGenerationResponse,
    TripPlanRequest,
)
from app.schemas.itinerary import (
    AccommodationOptionResponse,
    ItineraryDayResponse,
    TransportationOptionResponse,
)
from app.services.budget_service import BudgetService
from app.services.inspiration_service import InspirationAnalysisService
from app.services.itinerary_service import ItineraryService
from app.services.logistics_service import LogisticsService
from app.services.trip_service import TripService
from app.services.user_service import UserService


class TravelPlanningWorkflow:
    """
    Coordinates end-to-end trip planning for an existing Trip:
    1. Resource authorization & Trip loading
    2. Real-time weather grounding & packing list synthesis
    3. AI Itinerary generation via ItineraryPlannerAgent (Gemini / deterministic fallback)
    4. Database persistence (ItineraryDay, Activity, TripRevision) & Budget recalculation
    5. Live Server-Sent Events (SSE) progress tracking
    """

    def __init__(self, session: AsyncSession):
        self.session = session
        self.trip_service = TripService(session)

    async def _emit_event(
        self,
        run_id: str,
        agent_role: str,
        step_number: int,
        stage_name: str,
        status: str,
        message: str,
        metadata: Optional[Dict[str, Any]] = None,
    ) -> None:
        now = datetime.now(timezone.utc)
        event_id = str(uuid.uuid4())
        event_model = AgentEvent(
            id=event_id,
            run_id=run_id,
            agent_role=agent_role,
            step_number=step_number,
            stage_name=stage_name,
            status=status,
            message=message,
            event_metadata=metadata or {},
            timestamp=now,
        )
        self.session.add(event_model)
        await self.session.flush()

        await event_publisher.publish_event(
            run_id,
            AgentEventSchema(
                id=event_id,
                run_id=run_id,
                agent_role=agent_role,
                step_number=step_number,
                stage_name=stage_name,
                status=status,
                message=message,
                metadata=metadata or {},
                timestamp=now,
            ),
        )

    @staticmethod
    def _sanitize_time(value: Any) -> Optional[str]:
        if not isinstance(value, str):
            return None
        candidate = value.strip()
        if re.match(r"^([01]\d|2[0-3]):[0-5]\d$", candidate):
            return candidate
        return None

    @staticmethod
    def _parse_day_date(raw_date: Any, trip: Trip, day_index: int) -> date:
        if isinstance(raw_date, str):
            try:
                parsed = date.fromisoformat(raw_date.strip())
                if trip.start_date <= parsed <= trip.end_date:
                    return parsed
            except ValueError:
                pass
        candidate = trip.start_date + timedelta(days=day_index)
        if candidate > trip.end_date:
            return trip.end_date
        return candidate

    @staticmethod
    def _parse_cost(raw_cost: Any, default_currency: str) -> Tuple[Optional[float], str]:
        if isinstance(raw_cost, dict):
            amount = raw_cost.get("amount")
            currency = str(raw_cost.get("currency") or default_currency)[:3].upper()
            if amount is not None:
                try:
                    return max(0.0, float(amount)), currency
                except (TypeError, ValueError):
                    return None, default_currency
        elif isinstance(raw_cost, (int, float)):
            return max(0.0, float(raw_cost)), default_currency
        return None, default_currency

    @staticmethod
    def _map_activity_budget_category(category: str) -> str:
        cat = category.lower()
        if cat in ("flight", "transit", "train", "bus", "transportation", "drive"):
            return "transportation"
        if cat in ("hotel", "lodging", "stay", "hostel", "airbnb"):
            return "lodging"
        if cat in ("dining", "food", "restaurant", "cafe", "meal"):
            return "dining"
        return "activities"

    async def run_for_trip(
        self,
        trip_id: str,
        user_id: str,
        req: Optional[TripPlanRequest] = None,
    ) -> TripPlanGenerationResponse:
        trip = await self.trip_service.get_trip_model(trip_id, user_id)

        run_id = (req.run_id if req and req.run_id else None) or str(uuid.uuid4())
        saved_pref = await UserService(self.session).get_preferences(user_id)
        merged_preferences: Dict[str, Any] = {}
        if saved_pref:
            merged_preferences = {
                "travel_styles": saved_pref.travel_styles,
                "interests": saved_pref.interests,
                "preferred_activities": saved_pref.preferred_activities,
                "accommodation_preferences": saved_pref.accommodation_preferences,
                "transportation_preferences": saved_pref.transportation_preferences,
                "dietary_preferences": saved_pref.dietary_preferences,
                "pace": saved_pref.travel_pace,
                "budget_tier": saved_pref.budget_tier,
                "accessibility_needs": saved_pref.accessibility_needs,
                "this_or_that_choices": saved_pref.this_or_that_choices,
            }
            if saved_pref.notes:
                merged_preferences["profile_notes"] = saved_pref.notes

        if trip.trip_preferences:
            merged_preferences.update(trip.trip_preferences)

        if req and req.preferences:
            merged_preferences.update(req.preferences)

        preferences = merged_preferences

        # Ensure subscriber queue exists if a client connects ahead of execution
        event_publisher.get_or_create_queue(run_id)

        started_at = datetime.now(timezone.utc)
        input_payload = {
            "trip_id": trip.id,
            "origin_city": trip.origin_city,
            "destination_city": trip.destination.name,
            "destination_country": trip.destination.country,
            "start_date": trip.start_date.isoformat(),
            "end_date": trip.end_date.isoformat(),
            "party_size": trip.party_size,
            "children_count": trip.children_count,
            "children_ages": list(trip.children_ages or []),
            "flexible_dates": trip.flexible_dates,
            "total_budget": trip.total_budget_amount,
            "currency": trip.total_budget_currency,
            "preferences": preferences,
        }

        agent_run = AgentRun(
            id=run_id,
            trip_id=trip.id,
            orchestrator_run_id=run_id,
            agent_role=AgentRole.ORCHESTRATOR.value,
            status="in_progress",
            input_payload=input_payload,
            started_at=started_at,
        )
        self.session.add(agent_run)
        await self.session.flush()

        try:
            # ---------------------------------------------------------
            # Step 1: Orchestrator Start & Destination Discovery
            # ---------------------------------------------------------
            await self._emit_event(
                run_id=run_id,
                agent_role=AgentRole.ORCHESTRATOR.value,
                step_number=1,
                stage_name="planning_started",
                status="started",
                message=f"Coordinating trip planning for {trip.destination.name}.",
            )

            discovery_result = await DestinationDiscoveryAgent().execute(
                {
                    "city": trip.destination.name,
                    "country": trip.destination.country,
                    "interests": preferences.get("interests", []),
                    "limit": 12,
                }
            )
            discovered_places: List[Dict[str, Any]] = discovery_result.output.get("places", [])

            await self._emit_event(
                run_id=run_id,
                agent_role=AgentRole.DESTINATION_DISCOVERY.value,
                step_number=2,
                stage_name="destination_grounding",
                status="completed",
                message=f"Grounded {len(discovered_places)} points of interest in {trip.destination.name}.",
                metadata={"places_count": len(discovered_places)},
            )

            # ---------------------------------------------------------
            # Step 2: Weather Grounding & Wardrobe Prep
            # ---------------------------------------------------------
            weather_result = await WeatherWardrobeAgent().execute(
                {
                    "latitude": trip.destination.latitude,
                    "longitude": trip.destination.longitude,
                    "start_date": trip.start_date,
                    "end_date": trip.end_date,
                }
            )
            weather_dicts: List[Dict[str, Any]] = weather_result.output.get("weather_days", [])
            packing_list: List[str] = weather_result.output.get("packing_list", [])

            await self._emit_event(
                run_id=run_id,
                agent_role=AgentRole.WEATHER_WARDROBE.value,
                step_number=3,
                stage_name="weather_grounding",
                status="completed",
                message=f"Fetched {len(weather_dicts)}-day forecast and synthesized {len(packing_list)} wardrobe items for {trip.destination.name}.",
                metadata={"days_forecasted": len(weather_dicts), "packing_count": len(packing_list)},
            )

            # ---------------------------------------------------------
            # Step 3: Accommodation & Transportation Grounding
            # ---------------------------------------------------------
            stay_result = await AccommodationAgent().execute(
                {
                    "city": trip.destination.name,
                    "country": trip.destination.country,
                    "latitude": trip.destination.latitude,
                    "longitude": trip.destination.longitude,
                    "check_in": trip.start_date,
                    "check_out": trip.end_date,
                    "party_size": trip.party_size,
                    "currency": trip.total_budget_currency,
                    "total_budget": trip.total_budget_amount,
                    "accommodation_preferences": preferences.get("accommodation_preferences", []),
                }
            )
            raw_accommodations: List[Dict[str, Any]] = stay_result.output.get("accommodations", [])

            await self._emit_event(
                run_id=run_id,
                agent_role=AgentRole.ACCOMMODATION.value,
                step_number=4,
                stage_name="accommodation_grounding",
                status="completed",
                message=f"Prepared {len(raw_accommodations)} stay options in {trip.destination.name}.",
                metadata={"accommodations_count": len(raw_accommodations)},
            )

            transit_result = await TransportationAgent().execute(
                {
                    "origin_city": trip.origin_city,
                    "origin_latitude": trip.origin_latitude,
                    "origin_longitude": trip.origin_longitude,
                    "destination_city": trip.destination.name,
                    "destination_country": trip.destination.country,
                    "destination_latitude": trip.destination.latitude,
                    "destination_longitude": trip.destination.longitude,
                    "start_date": trip.start_date,
                    "end_date": trip.end_date,
                    "party_size": trip.party_size,
                    "currency": trip.total_budget_currency,
                    "total_budget": trip.total_budget_amount,
                    "transportation_preferences": preferences.get("transportation_preferences", []),
                    "arrival_travel_mode": preferences.get("arrival_travel_mode", "auto"),
                }
            )
            raw_transits: List[Dict[str, Any]] = transit_result.output.get("transportation_options", [])

            await self._emit_event(
                run_id=run_id,
                agent_role=AgentRole.TRANSPORTATION.value,
                step_number=5,
                stage_name="transportation_grounding",
                status="completed",
                message=f"Estimated {len(raw_transits)} arrival and local transit options.",
                metadata={"transportation_count": len(raw_transits)},
            )

            # ---------------------------------------------------------
            # Step 4: AI Itinerary Synthesis
            # ---------------------------------------------------------
            await self._emit_event(
                run_id=run_id,
                agent_role=AgentRole.ITINERARY_ROUTING.value,
                step_number=6,
                stage_name="itinerary_synthesis",
                status="in_progress",
                message=f"Synthesizing day-by-day itinerary for {trip.destination.name}...",
            )

            approved_res = await self.session.execute(
                select(InspirationFinding)
                .where(
                    InspirationFinding.trip_id == trip.id,
                    InspirationFinding.user_id == user_id,
                    InspirationFinding.approval_status == "approved",
                )
                .options(selectinload(InspirationFinding.source))
            )
            approved_models = list(approved_res.scalars().all())
            approved_inspirations = [
                {
                    "name": f.name,
                    "category": f.category,
                    "address": f.verified_address or f.city_hint or trip.destination.name,
                    "latitude": f.latitude if f.latitude is not None else trip.destination.latitude,
                    "longitude": f.longitude if f.longitude is not None else trip.destination.longitude,
                    "source_evidence": f.source_evidence,
                }
                for f in approved_models
            ]

            state: Dict[str, Any] = {
                "trip_id": trip.id,
                "user_id": user_id,
                "title": trip.title,
                "origin_city": trip.origin_city,
                "origin_country": trip.origin_country,
                "destination_city": trip.destination.name,
                "destination_country": trip.destination.country,
                "latitude": trip.destination.latitude,
                "longitude": trip.destination.longitude,
                "start_date": trip.start_date.isoformat(),
                "end_date": trip.end_date.isoformat(),
                "party_size": trip.party_size,
                "children_count": trip.children_count,
                "children_ages": list(trip.children_ages or []),
                "flexible_dates": trip.flexible_dates,
                "total_budget": trip.total_budget_amount if trip.total_budget_amount is not None else 1000.0,
                "currency": trip.total_budget_currency,
                "preferences": preferences,
                "weather_summary": weather_dicts,
                "packing_list": packing_list,
                "discovered_places": discovered_places,
                "approved_inspirations": approved_inspirations,
            }

            planner_agent = ItineraryPlannerAgent()
            exec_result = await planner_agent.execute(state)
            raw_days: List[Dict[str, Any]] = exec_result.output.get("itinerary_days", [])

            await self._emit_event(
                run_id=run_id,
                agent_role=AgentRole.ITINERARY_ROUTING.value,
                step_number=6,
                stage_name="itinerary_synthesis",
                status="completed",
                message=f"Generated {len(raw_days)} itinerary days via {exec_result.model_identifier}.",
                metadata={
                    "model_identifier": exec_result.model_identifier,
                    "model_invoked": exec_result.model_invoked,
                    "days_count": len(raw_days),
                },
            )

            # ---------------------------------------------------------
            # Step 3: Persist Itinerary & Recalculate Budget
            # ---------------------------------------------------------
            # Detach old pinned references before replacing draft itinerary days
            for f in approved_models:
                f.pinned_activity_id = None
            if approved_models:
                await self.session.flush()

            # Replace existing draft itinerary days for clean idempotent planning
            for existing_day in list(trip.itinerary_days):
                await self.session.delete(existing_day)
            await self.session.flush()

            persisted_day_pairs: List[Tuple[ItineraryDay, List[Activity]]] = []
            category_estimates: Dict[str, float] = {}

            for idx, day_payload in enumerate(raw_days):
                day_num = int(day_payload.get("day_number") or (idx + 1))
                day_date = self._parse_day_date(day_payload.get("date"), trip, idx)
                theme_title = day_payload.get("theme_title")
                if isinstance(theme_title, str):
                    theme_title = theme_title[:120]

                weather_summary = day_payload.get("weather_summary")
                if weather_summary is None and idx < len(weather_dicts):
                    weather_summary = weather_dicts[idx]

                day_model = ItineraryDay(
                    id=str(uuid.uuid4()),
                    trip_id=trip.id,
                    day_number=day_num,
                    date=day_date,
                    theme_title=theme_title,
                    weather_summary=weather_summary,
                )
                self.session.add(day_model)

                day_activities: List[Activity] = []
                for act_idx, act_payload in enumerate(day_payload.get("activities", [])):
                    act_name = str(act_payload.get("name") or f"Activity {act_idx + 1}")[:200]
                    act_category = str(act_payload.get("category") or "sightseeing")[:50]
                    act_desc = act_payload.get("description")
                    if isinstance(act_desc, str):
                        act_desc = act_desc[:1000]

                    start_time = self._sanitize_time(act_payload.get("start_time"))
                    end_time = self._sanitize_time(act_payload.get("end_time"))
                    if start_time and end_time and start_time > end_time:
                        start_time, end_time = None, None

                    duration_raw = act_payload.get("duration_minutes", 60)
                    try:
                        duration = max(1, min(1440, int(duration_raw)))
                    except (TypeError, ValueError):
                        duration = 60

                    location_name = str(act_payload.get("location_name") or trip.destination.name)[:255]
                    try:
                        act_lat = float(act_payload.get("latitude", trip.destination.latitude))
                        if not (-90.0 <= act_lat <= 90.0):
                            act_lat = trip.destination.latitude
                    except (TypeError, ValueError):
                        act_lat = trip.destination.latitude

                    try:
                        act_lon = float(act_payload.get("longitude", trip.destination.longitude))
                        if not (-180.0 <= act_lon <= 180.0):
                            act_lon = trip.destination.longitude
                    except (TypeError, ValueError):
                        act_lon = trip.destination.longitude

                    cost_amount, cost_currency = self._parse_cost(
                        act_payload.get("estimated_cost"),
                        trip.total_budget_currency,
                    )
                    if cost_amount is not None:
                        budget_cat = self._map_activity_budget_category(act_category)
                        category_estimates[budget_cat] = category_estimates.get(budget_cat, 0.0) + cost_amount

                    order_index = int(act_payload.get("order_index", act_idx))
                    booking_url = act_payload.get("booking_url")
                    if isinstance(booking_url, str):
                        booking_url = booking_url[:1024]

                    act_model = Activity(
                        id=str(uuid.uuid4()),
                        itinerary_day_id=day_model.id,
                        name=act_name,
                        category=act_category,
                        description=act_desc,
                        start_time=start_time,
                        end_time=end_time,
                        duration_minutes=duration,
                        location_name=location_name,
                        latitude=act_lat,
                        longitude=act_lon,
                        estimated_cost_amount=cost_amount,
                        estimated_cost_currency=cost_currency,
                        booking_required=bool(act_payload.get("booking_required", False)),
                        booking_url=booking_url,
                        order_index=max(0, order_index),
                        is_user_approved=False,
                        provenance_metadata={
                            "source": "ai_synthesized" if exec_result.model_invoked else "deterministic_estimate",
                            "provider_name": exec_result.model_identifier,
                            "run_id": run_id,
                        },
                    )
                    self.session.add(act_model)
                    day_activities.append(act_model)

                persisted_day_pairs.append((day_model, day_activities))

            # Preserve every user-approved inspiration finding cleanly as an ADDITION
            pending_pin_links: List[Tuple[InspirationFinding, Activity]] = []
            if approved_models:
                if not persisted_day_pairs:
                    day1 = ItineraryDay(
                        id=str(uuid.uuid4()),
                        trip_id=trip.id,
                        day_number=1,
                        date=trip.start_date,
                        theme_title=f"Day 1 — Inspired Picks in {trip.destination.name}",
                    )
                    self.session.add(day1)
                    persisted_day_pairs.append((day1, []))

                all_generated = [
                    act
                    for _, acts in persisted_day_pairs
                    for act in acts
                ]
                for f in approved_models:
                    f_norm = f.name.strip().lower()
                    matched_act = next(
                        (
                            act
                            for act in all_generated
                            if f_norm and (f_norm in act.name.lower() or act.name.lower() in f_norm)
                        ),
                        None,
                    )
                    source_type = f.source.source_type if f.source else "inspiration"
                    source_title = f.source.title if f.source else None
                    if matched_act is not None:
                        matched_act.is_user_approved = True
                        matched_act.provenance_metadata = {
                            **(matched_act.provenance_metadata or {}),
                            "source": "inspiration_finding",
                            "source_type": source_type,
                            "source_title": source_title,
                            "finding_id": f.id,
                            "source_evidence": f.source_evidence,
                            "geo_verified": bool(f.geo_verified),
                        }
                        pending_pin_links.append((f, matched_act))
                    else:
                        target_day_model, target_acts = min(
                            persisted_day_pairs,
                            key=lambda pair: (len(pair[1]), pair[0].day_number),
                        )
                        act_category = InspirationAnalysisService._map_finding_to_activity_category(
                            f.category
                        )
                        start_t, end_t, cost_amt, cost_curr = (
                            InspirationAnalysisService._choose_slot_and_cost(
                                existing_activities=target_acts,
                                activity_category=act_category,
                                cost_tier=f.estimated_cost_tier,
                                currency=trip.total_budget_currency,
                            )
                        )
                        budget_cat = self._map_activity_budget_category(act_category)
                        category_estimates[budget_cat] = (
                            category_estimates.get(budget_cat, 0.0) + cost_amt
                        )
                        pinned_act = Activity(
                            id=str(uuid.uuid4()),
                            itinerary_day_id=target_day_model.id,
                            name=f.name,
                            category=act_category,
                            description=f.description or f"Added from inspiration: {f.source_evidence}",
                            start_time=start_t,
                            end_time=end_t,
                            duration_minutes=90,
                            location_name=f.verified_address or f.city_hint or trip.destination.name,
                            latitude=f.latitude if f.latitude is not None else trip.destination.latitude,
                            longitude=f.longitude if f.longitude is not None else trip.destination.longitude,
                            estimated_cost_amount=cost_amt,
                            estimated_cost_currency=cost_curr,
                            booking_required=False,
                            order_index=len(target_acts),
                            is_user_approved=True,
                            provenance_metadata={
                                "source": "inspiration_finding",
                                "source_type": source_type,
                                "source_title": source_title,
                                "finding_id": f.id,
                                "source_evidence": f.source_evidence,
                                "geo_verified": bool(f.geo_verified),
                            },
                        )
                        self.session.add(pinned_act)
                        target_acts.append(pinned_act)
                        all_generated.append(pinned_act)
                        pending_pin_links.append((f, pinned_act))

            # Guarantee every day still includes a food stop, a rest break, and non-inspiration highlights
            used_discovery_names = {
                act.name.strip().lower()
                for _, acts in persisted_day_pairs
                for act in acts
            }
            for day_model, day_activities in persisted_day_pairs:
                if not any(a.category == "dining" for a in day_activities):
                    d_start, d_end, d_cost, d_curr = (
                        InspirationAnalysisService._choose_slot_and_cost(
                            existing_activities=day_activities,
                            activity_category="dining",
                            cost_tier="moderate",
                            currency=trip.total_budget_currency,
                        )
                    )
                    food_act = Activity(
                        id=str(uuid.uuid4()),
                        itinerary_day_id=day_model.id,
                        name=f"Local Culinary & Dining Stop in {trip.destination.name}",
                        category="dining",
                        description=f"Enjoy regional dishes and local specialties in {trip.destination.name}.",
                        start_time=d_start,
                        end_time=d_end,
                        duration_minutes=90,
                        location_name=f"{trip.destination.name} Dining District",
                        latitude=trip.destination.latitude,
                        longitude=trip.destination.longitude,
                        estimated_cost_amount=d_cost,
                        estimated_cost_currency=d_curr,
                        booking_required=False,
                        order_index=len(day_activities),
                        is_user_approved=False,
                        provenance_metadata={
                            "source": "ai_synthesized" if exec_result.model_invoked else "deterministic_estimate",
                            "provider_name": exec_result.model_identifier,
                            "run_id": run_id,
                        },
                    )
                    self.session.add(food_act)
                    day_activities.append(food_act)
                    category_estimates["food"] = category_estimates.get("food", 0.0) + d_cost

                if not any(a.category == "relaxation" for a in day_activities):
                    used_starts = {a.start_time for a in day_activities if a.start_time}
                    rest_slot = next(
                        (
                            slot
                            for slot in [
                                ("15:30", "16:30"),
                                ("16:00", "17:00"),
                                ("11:00", "12:00"),
                                ("14:30", "15:30"),
                            ]
                            if slot[0] not in used_starts
                        ),
                        None,
                    )
                    if rest_slot is None:
                        r_start, r_end, _, _ = InspirationAnalysisService._choose_slot_and_cost(
                            existing_activities=day_activities,
                            activity_category="relaxation",
                            cost_tier="budget",
                            currency=trip.total_budget_currency,
                        )
                    else:
                        r_start, r_end = rest_slot
                    rest_cost = 12.0
                    rest_act = Activity(
                        id=str(uuid.uuid4()),
                        itinerary_day_id=day_model.id,
                        name=f"Relaxed Café & Rest Break in {trip.destination.name}",
                        category="relaxation",
                        description=f"Unhurried downtime to rest, recharge, and enjoy a local café in {trip.destination.name}.",
                        start_time=r_start,
                        end_time=r_end,
                        duration_minutes=60,
                        location_name=f"{trip.destination.name} Café Quarter",
                        latitude=trip.destination.latitude,
                        longitude=trip.destination.longitude,
                        estimated_cost_amount=rest_cost,
                        estimated_cost_currency=trip.total_budget_currency,
                        booking_required=False,
                        order_index=len(day_activities),
                        is_user_approved=False,
                        provenance_metadata={
                            "source": "ai_synthesized" if exec_result.model_invoked else "deterministic_estimate",
                            "provider_name": exec_result.model_identifier,
                            "run_id": run_id,
                        },
                    )
                    self.session.add(rest_act)
                    day_activities.append(rest_act)
                    rest_budget_cat = self._map_activity_budget_category("relaxation")
                    category_estimates[rest_budget_cat] = (
                        category_estimates.get(rest_budget_cat, 0.0) + rest_cost
                    )

                has_local_highlight = any(
                    a.category not in ("dining", "relaxation")
                    and (a.provenance_metadata or {}).get("source") != "inspiration_finding"
                    for a in day_activities
                )
                if not has_local_highlight:
                    unused_place = next(
                        (
                            p
                            for p in discovered_places
                            if p.get("name")
                            and str(p["name"]).strip().lower() not in used_discovery_names
                        ),
                        None,
                    )
                    h_name = (
                        str(unused_place["name"])
                        if unused_place
                        else f"{trip.destination.name} Historic Quarter Walk"
                    )
                    used_discovery_names.add(h_name.strip().lower())
                    h_start, h_end, h_cost, h_curr = (
                        InspirationAnalysisService._choose_slot_and_cost(
                            existing_activities=day_activities,
                            activity_category="sightseeing",
                            cost_tier="budget",
                            currency=trip.total_budget_currency,
                        )
                    )
                    highlight_act = Activity(
                        id=str(uuid.uuid4()),
                        itinerary_day_id=day_model.id,
                        name=h_name,
                        category="sightseeing",
                        description=f"Explore a signature neighborhood and cultural highlight in {trip.destination.name}.",
                        start_time=h_start,
                        end_time=h_end,
                        duration_minutes=90,
                        location_name=str(
                            unused_place.get("address")
                            if unused_place
                            else f"{trip.destination.name} Historic Center"
                        )[:255],
                        latitude=(
                            float(unused_place["latitude"])
                            if unused_place and unused_place.get("latitude") is not None
                            else trip.destination.latitude
                        ),
                        longitude=(
                            float(unused_place["longitude"])
                            if unused_place and unused_place.get("longitude") is not None
                            else trip.destination.longitude
                        ),
                        estimated_cost_amount=h_cost,
                        estimated_cost_currency=h_curr,
                        booking_required=False,
                        order_index=len(day_activities),
                        is_user_approved=False,
                        provenance_metadata={
                            "source": "ai_synthesized" if exec_result.model_invoked else "deterministic_estimate",
                            "provider_name": exec_result.model_identifier,
                            "run_id": run_id,
                        },
                    )
                    self.session.add(highlight_act)
                    day_activities.append(highlight_act)
                    h_budget_cat = self._map_activity_budget_category("sightseeing")
                    category_estimates[h_budget_cat] = (
                        category_estimates.get(h_budget_cat, 0.0) + h_cost
                    )

                day_activities.sort(key=lambda a: (a.start_time or "23:59", a.order_index))
                for idx_act, act in enumerate(day_activities):
                    act.order_index = idx_act

            # Replace previously generated accommodation & transportation options
            for existing_stay in list(trip.accommodation_options or []):
                await self.session.delete(existing_stay)
            for existing_transit in list(trip.transportation_options or []):
                await self.session.delete(existing_transit)
            await self.session.flush()

            persisted_accommodations: List[AccommodationOption] = []
            for stay_payload in raw_accommodations:
                stay_model = AccommodationOption(
                    id=str(uuid.uuid4()),
                    trip_id=trip.id,
                    name=str(stay_payload["name"])[:200],
                    type=str(stay_payload.get("type", "hotel"))[:50],
                    check_in_date=stay_payload["check_in_date"],
                    check_out_date=stay_payload["check_out_date"],
                    address=str(stay_payload["address"])[:255],
                    latitude=float(stay_payload["latitude"]),
                    longitude=float(stay_payload["longitude"]),
                    price_per_night=float(stay_payload["price_per_night"]),
                    total_price=float(stay_payload["total_price"]),
                    currency=str(stay_payload.get("currency", trip.total_budget_currency))[:3],
                    selected=bool(stay_payload.get("selected", False)),
                    rating=stay_payload.get("rating"),
                    provenance_metadata=dict(stay_payload.get("provenance_metadata") or {}),
                )
                self.session.add(stay_model)
                persisted_accommodations.append(stay_model)
                if stay_model.selected:
                    category_estimates["lodging"] = (
                        category_estimates.get("lodging", 0.0) + stay_model.total_price
                    )

            persisted_transits: List[TransportationOption] = []
            for transit_payload in raw_transits:
                transit_model = TransportationOption(
                    id=str(uuid.uuid4()),
                    trip_id=trip.id,
                    mode=str(transit_payload["mode"])[:30],
                    departure_time=str(transit_payload["departure_time"])[:30],
                    arrival_time=str(transit_payload["arrival_time"])[:30],
                    origin_name=str(transit_payload["origin_name"])[:200],
                    destination_name=str(transit_payload["destination_name"])[:200],
                    carrier_or_provider=transit_payload.get("carrier_or_provider"),
                    estimated_cost_amount=float(transit_payload["estimated_cost_amount"]),
                    currency=str(transit_payload.get("currency", trip.total_budget_currency))[:3],
                    selected=bool(transit_payload.get("selected", False)),
                    provenance_metadata=dict(transit_payload.get("provenance_metadata") or {}),
                )
                self.session.add(transit_model)
                persisted_transits.append(transit_model)
                if transit_model.selected:
                    category_estimates["transportation"] = (
                        category_estimates.get("transportation", 0.0)
                        + transit_model.estimated_cost_amount
                    )

            # Phase A flush: insert ItineraryDay, Activity, AccommodationOption & TransportationOption rows
            await self.session.flush()
            # Phase B flush: link inspiration_findings.pinned_activity_id safely after activities exist
            for finding_obj, act_obj in pending_pin_links:
                finding_obj.pinned_activity_id = act_obj.id
            if pending_pin_links:
                await self.session.flush()

            persisted_day_responses: List[ItineraryDayResponse] = [
                ItineraryService._format_day(day_model, day_activities)
                for day_model, day_activities in persisted_day_pairs
            ]
            persisted_accommodation_responses: List[AccommodationOptionResponse] = [
                LogisticsService.format_accommodation(m) for m in persisted_accommodations
            ]
            persisted_transportation_responses: List[TransportationOptionResponse] = [
                LogisticsService.format_transportation(m) for m in persisted_transits
            ]

            budget_breakdown = BudgetService.calculate_breakdown(
                trip_id=trip.id,
                currency=trip.total_budget_currency,
                total_budget=trip.total_budget_amount if trip.total_budget_amount is not None else 0.0,
                category_estimates=category_estimates,
            )

            # Update trip status and record immutable revision
            trip.status = "planned"
            new_rev_id = str(uuid.uuid4())
            rev_num = len(trip.revisions) + 1 if trip.revisions else 2
            revision = TripRevision(
                id=new_rev_id,
                trip_id=trip.id,
                revision_number=rev_num,
                change_summary=f"AI travel plan generated ({len(persisted_day_responses)} days)",
                trigger_source="agent_workflow",
                snapshot_data={
                    "run_id": run_id,
                    "days_count": len(persisted_day_responses),
                    "accommodations_count": len(persisted_accommodation_responses),
                    "transportation_count": len(persisted_transportation_responses),
                    "model_identifier": exec_result.model_identifier,
                    "packing_list": packing_list,
                },
                created_by=user_id,
            )
            self.session.add(revision)
            trip.current_revision_id = new_rev_id

            completed_at = datetime.now(timezone.utc)
            agent_run.status = "completed"
            agent_run.completed_at = completed_at
            agent_run.execution_duration_ms = exec_result.execution_duration_ms
            agent_run.model_identifier = exec_result.model_identifier
            agent_run.output_payload = {
                "days_generated": len(persisted_day_responses),
                "accommodations_count": len(persisted_accommodation_responses),
                "transportation_count": len(persisted_transportation_responses),
                "packing_list": packing_list,
                "deterministic_checksum": budget_breakdown.deterministic_checksum,
            }
            await self.session.flush()

            await self._emit_event(
                run_id=run_id,
                agent_role=AgentRole.BUDGET.value,
                step_number=7,
                stage_name="budget_and_persistence",
                status="completed",
                message="Saved itinerary days, stays, transit, and recalculated deterministic budget.",
                metadata={
                    "days_saved": len(persisted_day_responses),
                    "accommodations_saved": len(persisted_accommodation_responses),
                    "transportation_saved": len(persisted_transportation_responses),
                    "total_estimated_cost": budget_breakdown.total_estimated_cost.amount,
                },
            )

            return TripPlanGenerationResponse(
                run_id=run_id,
                trip_id=trip.id,
                status="completed",
                model_identifier=exec_result.model_identifier,
                itinerary_days=persisted_day_responses,
                accommodations=persisted_accommodation_responses,
                transportation_options=persisted_transportation_responses,
                budget_breakdown=budget_breakdown,
                packing_list=packing_list,
            )

        except Exception as exc:
            try:
                await self.session.rollback()
            except Exception:
                pass
            logger.error(f"TravelPlanningWorkflow failed for trip {trip_id}: {exc}")
            raise
