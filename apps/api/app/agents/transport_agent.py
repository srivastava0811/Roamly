import math
import time
from datetime import date
from typing import Any, Dict, List, Optional
from urllib.parse import quote_plus

from app.agents.base import AgentExecutionResult, AgentRole, BaseAgent


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_radius_km = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(dlon / 2) ** 2
    )
    return 2.0 * earth_radius_km * math.asin(min(1.0, math.sqrt(a)))


class TransportationAgent(BaseAgent):
    """Generates arrival/departure (flight, drive, rail, coach) and internal local mobility options."""

    def __init__(self) -> None:
        super().__init__(
            role=AgentRole.TRANSPORTATION,
            name="Transportation and Mobility Agent",
            description="Discovers and optimizes flights, driving routes, rail, and local transit.",
        )

    async def execute(self, state: Dict[str, Any]) -> AgentExecutionResult:
        started_ms = int(time.perf_counter() * 1000)

        origin_city = (state.get("origin_city") or "").strip()
        origin_lat = state.get("origin_latitude")
        origin_lon = state.get("origin_longitude")
        destination_city = str(state.get("destination_city", "Destination")).strip() or "Destination"
        dest_lat = state.get("destination_latitude")
        dest_lon = state.get("destination_longitude")

        start_date_raw = state.get("start_date")
        end_date_raw = state.get("end_date")
        start_dt = (
            start_date_raw
            if isinstance(start_date_raw, date)
            else date.fromisoformat(str(start_date_raw))
        )
        end_dt = (
            end_date_raw
            if isinstance(end_date_raw, date)
            else date.fromisoformat(str(end_date_raw))
        )

        days = max(1, (end_dt - start_dt).days + 1)
        party_size = max(1, int(state.get("party_size", 1)))
        currency = str(state.get("currency", "USD") or "USD")[:3].upper()
        total_budget_raw = state.get("total_budget")
        total_budget = float(total_budget_raw) if total_budget_raw is not None else 0.0
        requested_mode = str(state.get("arrival_travel_mode") or "auto").lower().strip()

        distance_km: Optional[float] = None
        if (
            origin_lat is not None
            and origin_lon is not None
            and dest_lat is not None
            and dest_lon is not None
        ):
            distance_km = round(
                _haversine_km(float(origin_lat), float(origin_lon), float(dest_lat), float(dest_lon)),
                1,
            )

        origin_label = origin_city if origin_city else f"{destination_city} Arrival Hub"
        flight_query = (
            f"Round trip flights from {origin_city} to {destination_city}"
            if origin_city
            else f"Round trip flights to {destination_city}"
        )

        # Resolve effective arrival travel mode
        if requested_mode in ("flight", "drive", "train", "bus"):
            effective_mode = requested_mode
        elif origin_city and (distance_km is None or distance_km > 450.0):
            effective_mode = "flight"
        elif origin_city:
            effective_mode = "train"
        else:
            effective_mode = "auto_arrival"

        origin_coords = (
            {"latitude": float(origin_lat), "longitude": float(origin_lon)}
            if origin_lat is not None and origin_lon is not None
            else None
        )
        dest_coords = (
            {"latitude": float(dest_lat), "longitude": float(dest_lon)}
            if dest_lat is not None and dest_lon is not None
            else None
        )

        def _arrival_option(
            *,
            mode: str,
            carrier: str,
            dep_time: str,
            arr_time: str,
            outbound_summary: str,
            return_summary: str,
            cost_amount: float,
            selected: bool,
            tier: str,
            booking_url: str,
            extra_meta: Optional[Dict[str, Any]] = None,
        ) -> Dict[str, Any]:
            meta: Dict[str, Any] = {
                "source": "deterministic_estimate",
                "provider_name": "RoamlyTransportEstimator",
                "is_live": False,
                "is_estimate": True,
                "travel_scope": "arrival_departure",
                "arrival_travel_mode": requested_mode,
                "round_trip": True,
                "tier": tier,
                "passengers": party_size,
                "distance_km": distance_km,
                "outbound_leg": {
                    "date": start_dt.isoformat(),
                    "depart": dep_time,
                    "arrive": arr_time,
                    "summary": outbound_summary,
                },
                "return_leg": {
                    "date": end_dt.isoformat(),
                    "depart": "16:30",
                    "arrive": "20:15",
                    "summary": return_summary,
                },
                "booking_url": booking_url,
                "notes": "Round-trip estimate calibrated by route and party size. Check live carrier fares before booking.",
            }
            if extra_meta:
                meta.update(extra_meta)
            return {
                "mode": mode,
                "departure_time": f"{start_dt.isoformat()}T{dep_time}:00Z",
                "arrival_time": f"{end_dt.isoformat()}T20:15:00Z",
                "origin_name": origin_label,
                "destination_name": destination_city,
                "carrier_or_provider": carrier,
                "estimated_cost_amount": round(cost_amount, 2),
                "currency": currency,
                "selected": selected,
                "provenance_metadata": meta,
            }

        arrival_options: List[Dict[str, Any]] = []

        if effective_mode == "flight":
            raw_unit = 190.0 + (distance_km * 0.095) if distance_km is not None else 360.0
            std_unit = max(145.0, min(980.0, raw_unit))
            if total_budget > 0:
                std_unit = min(std_unit, max(145.0, (total_budget * 0.34) / party_size))
            std_cost = round(std_unit * party_size, 2)
            flight_link = f"https://www.google.com/travel/flights?q={quote_plus(flight_query)}"
            arrival_options = [
                _arrival_option(
                    mode="flight",
                    carrier="Direct / Standard Round-Trip Airlines (Est.)",
                    dep_time="08:30",
                    arr_time="12:45",
                    outbound_summary=f"Outbound {origin_label} -> {destination_city} (Morning departure)",
                    return_summary=f"Return {destination_city} -> {origin_label} (Afternoon departure)",
                    cost_amount=std_cost,
                    selected=True,
                    tier="standard_roundtrip",
                    booking_url=flight_link,
                ),
                _arrival_option(
                    mode="flight",
                    carrier="Economy Saver 1-Stop Round-Trip (Est.)",
                    dep_time="13:20",
                    arr_time="19:10",
                    outbound_summary=f"Outbound {origin_label} -> {destination_city} (1 connection)",
                    return_summary=f"Return {destination_city} -> {origin_label} (1 connection)",
                    cost_amount=std_cost * 0.82,
                    selected=False,
                    tier="saver_roundtrip",
                    booking_url=flight_link,
                ),
                _arrival_option(
                    mode="flight",
                    carrier="Flexible Cabin / Priority Round-Trip (Est.)",
                    dep_time="10:15",
                    arr_time="14:10",
                    outbound_summary=f"Outbound {origin_label} -> {destination_city} (Refundable fare)",
                    return_summary=f"Return {destination_city} -> {origin_label} (Checked bag + flex change)",
                    cost_amount=std_cost * 1.28,
                    selected=False,
                    tier="flexible_roundtrip",
                    booking_url=flight_link,
                ),
            ]
        elif effective_mode == "drive":
            one_way_road_km = round(
                (distance_km * 1.22)
                if (distance_km is not None and distance_km > 0)
                else 420.0,
                1,
            )
            one_way_hours = round(max(0.8, one_way_road_km / 85.0), 1)
            round_trip_km = round(one_way_road_km * 2.0, 1)
            fuel_cost = round((round_trip_km / 11.5) * 1.15, 2)
            tolls_cost = round(round_trip_km * 0.03, 2)
            direct_drive_total = round(fuel_cost + tolls_cost, 2)

            maps_query = (
                f"https://www.google.com/maps/dir/?api=1&origin={quote_plus(origin_label)}"
                f"&destination={quote_plus(destination_city)}&travelmode=driving"
            )
            arrival_options = [
                _arrival_option(
                    mode="drive",
                    carrier=f"Direct Highway Road Trip (~{one_way_hours}h each way)",
                    dep_time="08:00",
                    arr_time="13:30",
                    outbound_summary=f"Outbound drive {origin_label} -> {destination_city} (~{one_way_road_km} km)",
                    return_summary=f"Return drive {destination_city} -> {origin_label} (~{one_way_road_km} km)",
                    cost_amount=direct_drive_total,
                    selected=True,
                    tier="direct_drive",
                    booking_url=maps_query,
                    extra_meta={
                        "road_distance_km": one_way_road_km,
                        "round_trip_road_km": round_trip_km,
                        "estimated_drive_hours": one_way_hours,
                        "fuel_estimate": fuel_cost,
                        "tolls_estimate": tolls_cost,
                        "origin_coordinates": origin_coords,
                        "destination_coordinates": dest_coords,
                        "notes": "Round-trip fuel and toll estimate along fastest highway corridor.",
                    },
                ),
                _arrival_option(
                    mode="drive",
                    carrier=f"Scenic Route with Breaks (~{round(one_way_hours * 1.15, 1)}h each way)",
                    dep_time="08:30",
                    arr_time="14:45",
                    outbound_summary=f"Outbound scenic corridor {origin_label} -> {destination_city} (~{round(one_way_road_km * 1.12, 1)} km)",
                    return_summary=f"Return scenic corridor {destination_city} -> {origin_label}",
                    cost_amount=direct_drive_total * 1.12,
                    selected=False,
                    tier="scenic_drive",
                    booking_url=maps_query,
                    extra_meta={
                        "road_distance_km": round(one_way_road_km * 1.12, 1),
                        "round_trip_road_km": round(round_trip_km * 1.12, 1),
                        "estimated_drive_hours": round(one_way_hours * 1.15, 1),
                        "fuel_estimate": round(fuel_cost * 1.12, 2),
                        "tolls_estimate": round(tolls_cost * 0.75, 2),
                        "origin_coordinates": origin_coords,
                        "destination_coordinates": dest_coords,
                        "notes": "Lower-toll scenic route allowing relaxed rest stops along the way.",
                    },
                ),
            ]
        elif effective_mode == "train":
            rail_unit = max(48.0, min(290.0, (distance_km or 260.0) * 0.30))
            rail_total = round(rail_unit * party_size, 2)
            rail_link = f"https://www.google.com/search?q={quote_plus(f'Trains from {origin_label} to {destination_city}')}"
            arrival_options = [
                _arrival_option(
                    mode="train",
                    carrier="Express Round-Trip Intercity Rail (Est.)",
                    dep_time="09:10",
                    arr_time="12:05",
                    outbound_summary=f"Outbound express train {origin_label} -> {destination_city}",
                    return_summary=f"Return express train {destination_city} -> {origin_label}",
                    cost_amount=rail_total,
                    selected=True,
                    tier="express_rail",
                    booking_url=rail_link,
                ),
                _arrival_option(
                    mode="train",
                    carrier="Standard Regional Round-Trip Rail (Est.)",
                    dep_time="11:20",
                    arr_time="15:10",
                    outbound_summary=f"Outbound regional train {origin_label} -> {destination_city}",
                    return_summary=f"Return regional train {destination_city} -> {origin_label}",
                    cost_amount=rail_total * 0.78,
                    selected=False,
                    tier="regional_rail",
                    booking_url=rail_link,
                ),
            ]
        elif effective_mode == "bus":
            coach_unit = max(28.0, min(160.0, (distance_km or 240.0) * 0.16))
            coach_total = round(coach_unit * party_size, 2)
            coach_link = f"https://www.google.com/search?q={quote_plus(f'Intercity bus from {origin_label} to {destination_city}')}"
            arrival_options = [
                _arrival_option(
                    mode="bus",
                    carrier="Express Intercity Coach Round-Trip (Est.)",
                    dep_time="08:45",
                    arr_time="13:00",
                    outbound_summary=f"Outbound express coach {origin_label} -> {destination_city}",
                    return_summary=f"Return express coach {destination_city} -> {origin_label}",
                    cost_amount=coach_total,
                    selected=True,
                    tier="express_coach",
                    booking_url=coach_link,
                ),
                _arrival_option(
                    mode="bus",
                    carrier="Economy Saver Coach Round-Trip (Est.)",
                    dep_time="12:30",
                    arr_time="17:20",
                    outbound_summary=f"Outbound saver coach {origin_label} -> {destination_city}",
                    return_summary=f"Return saver coach {destination_city} -> {origin_label}",
                    cost_amount=coach_total * 0.80,
                    selected=False,
                    tier="saver_coach",
                    booking_url=coach_link,
                ),
            ]
        else:
            transfer_total = round(42.0 * party_size, 2)
            transfer_link = f"https://www.google.com/search?q={quote_plus(f'{destination_city} airport express train')}"
            arrival_options = [
                _arrival_option(
                    mode="train",
                    carrier=f"{destination_city} Airport Express & Arrival Bundle (Est.)",
                    dep_time="10:00",
                    arr_time="10:45",
                    outbound_summary=f"Arrival airport rail transfer into {destination_city} center",
                    return_summary=f"Departure rail transfer back from {destination_city} center",
                    cost_amount=transfer_total,
                    selected=True,
                    tier="airport_express",
                    booking_url=transfer_link,
                    extra_meta={
                        "notes": "Add your departure city in Edit Trip to estimate full origin-to-destination flights or driving."
                    },
                ),
                _arrival_option(
                    mode="bus",
                    carrier=f"{destination_city} Shared Airport Coach (Est.)",
                    dep_time="10:15",
                    arr_time="11:10",
                    outbound_summary=f"Arrival shared shuttle into {destination_city}",
                    return_summary=f"Return shuttle back to terminal",
                    cost_amount=transfer_total * 0.75,
                    selected=False,
                    tier="airport_shuttle",
                    booking_url=transfer_link,
                ),
            ]

        # Group B: Internal Local Mobility options for getting around the destination
        local_guide = {
            "airport_transfer_tip": f"Rail or express airport shuttles typically reach central {destination_city} in 25–45 minutes while avoiding peak traffic.",
            "transit_card_tip": f"Pick up a contactless metro/bus smartcard on Day 1 for seamless tap-and-go rides across {destination_city} neighborhoods.",
            "walking_and_rideshare_tip": f"Group nearby sights into walkable morning/afternoon loops and save rideshares for evening dining or rainy hops.",
        }

        metro_total = round(12.0 * days * party_size, 2)
        rideshare_units = max(1, (party_size + 1) // 2)
        rideshare_total = round(28.0 * days * rideshare_units, 2)
        rental_total = round(68.0 * days, 2)

        def _local_option(
            *,
            mode: str,
            carrier: str,
            route_dest: str,
            cost_amount: float,
            selected: bool,
            tier: str,
            note: str,
        ) -> Dict[str, Any]:
            return {
                "mode": mode,
                "departure_time": f"{start_dt.isoformat()}T08:00:00Z",
                "arrival_time": f"{end_dt.isoformat()}T22:00:00Z",
                "origin_name": f"{destination_city} City Center",
                "destination_name": route_dest,
                "carrier_or_provider": carrier,
                "estimated_cost_amount": round(cost_amount, 2),
                "currency": currency,
                "selected": selected,
                "provenance_metadata": {
                    "source": "deterministic_estimate",
                    "provider_name": "RoamlyTransportEstimator",
                    "is_live": False,
                    "is_estimate": True,
                    "travel_scope": "local_transit",
                    "tier": tier,
                    "days": days,
                    "passengers": party_size,
                    "local_guide": local_guide,
                    "booking_url": f"https://www.google.com/maps/search/?api=1&query={quote_plus(f'{destination_city} public transit')}",
                    "notes": note,
                },
            }

        local_options = [
            _local_option(
                mode="subway",
                carrier=f"{destination_city} Metro, Tram & Walk Pass ({days}d)",
                route_dest=f"Public Transit & Walking ({days} days)",
                cost_amount=metro_total,
                selected=True,
                tier="public_transit",
                note="Best value for dense central neighborhoods and landmark hopping.",
            ),
            _local_option(
                mode="rideshare",
                carrier=f"Walk + On-Demand Rideshare / Taxi ({days}d)",
                route_dest=f"Door-to-Door Rideshare Mix ({days} days)",
                cost_amount=rideshare_total,
                selected=False,
                tier="rideshare_mix",
                note="Balanced door-to-door comfort for families, luggage, or late evenings.",
            ),
            _local_option(
                mode="drive",
                carrier=f"Local Rental Car + City Parking ({days}d)",
                route_dest=f"Local Self-Drive Rental ({days} days)",
                cost_amount=rental_total,
                selected=False,
                tier="local_rental",
                note="Ideal when exploring beaches, viewpoints, or countryside outside town.",
            ),
        ]

        all_options = [*arrival_options, *local_options]
        duration_ms = max(1, int(time.perf_counter() * 1000) - started_ms)
        return AgentExecutionResult(
            agent_role=self.role,
            status="completed",
            output={
                "transportation_options": all_options,
                "count": len(all_options),
                "distance_km": distance_km,
                "arrival_travel_mode": effective_mode,
            },
            execution_duration_ms=duration_ms,
            model_invoked=False,
            model_identifier="RoamlyTransportEstimator",
        )
