import time
from datetime import date
from typing import Any, Dict, List
from urllib.parse import quote_plus

from app.agents.base import AgentExecutionResult, AgentRole, BaseAgent


def _resolve_preferred_stay_type(prefs: List[str]) -> str:
    joined = " ".join(prefs).lower()
    if "apartment" in joined or "loft" in joined or "airbnb" in joined:
        return "apartment"
    if "guesthouse" in joined or "ryokan" in joined:
        return "guesthouse"
    if "hostel" in joined:
        return "hostel"
    if "resort" in joined:
        return "resort"
    return "hotel"


class AccommodationAgent(BaseAgent):
    """Generates budget-calibrated, geographically positioned lodging options with explicit estimate provenance."""

    def __init__(self) -> None:
        super().__init__(
            role=AgentRole.ACCOMMODATION,
            name="Accommodation Agent",
            description="Discovers hotels, apartments, and vacation rentals matched to traveler constraints.",
        )

    async def execute(self, state: Dict[str, Any]) -> AgentExecutionResult:
        started_ms = int(time.perf_counter() * 1000)
        city = str(state.get("city", "Destination")).strip() or "Destination"
        country = str(state.get("country", "")).strip()
        latitude = float(state.get("latitude", 0.0))
        longitude = float(state.get("longitude", 0.0))

        check_in_raw = state.get("check_in")
        check_out_raw = state.get("check_out")
        check_in = (
            check_in_raw
            if isinstance(check_in_raw, date)
            else date.fromisoformat(str(check_in_raw))
        )
        check_out = (
            check_out_raw
            if isinstance(check_out_raw, date)
            else date.fromisoformat(str(check_out_raw))
        )

        nights = max(1, (check_out - check_in).days)
        party_size = max(1, int(state.get("party_size", 1)))
        currency = str(state.get("currency", "USD") or "USD")[:3].upper()
        total_budget_raw = state.get("total_budget")
        total_budget = float(total_budget_raw) if total_budget_raw is not None else 0.0
        prefs = [str(p) for p in (state.get("accommodation_preferences") or [])]

        if total_budget > 0:
            raw_nightly = (total_budget * 0.35) / nights
            base_nightly = max(45.0, min(450.0, raw_nightly))
        else:
            base_nightly = 135.0

        recommended_type = _resolve_preferred_stay_type(prefs)
        location_suffix = f"{city}, {country}" if country else city

        def _build_option(
            *,
            name: str,
            stay_type: str,
            multiplier: float,
            lat_offset: float,
            lon_offset: float,
            address: str,
            rating: float,
            amenities: List[str],
            selected: bool,
            tier_label: str,
        ) -> Dict[str, Any]:
            nightly = round(base_nightly * multiplier, 2)
            total = round(nightly * nights, 2)
            booking_url = f"https://www.google.com/travel/hotels?q={quote_plus(f'{name} {city}')}"
            return {
                "name": name,
                "type": stay_type,
                "check_in_date": check_in,
                "check_out_date": check_out,
                "address": address,
                "latitude": round(latitude + lat_offset, 6),
                "longitude": round(longitude + lon_offset, 6),
                "price_per_night": nightly,
                "total_price": total,
                "currency": currency,
                "selected": selected,
                "rating": rating,
                "provenance_metadata": {
                    "source": "deterministic_estimate",
                    "provider_name": "RoamlyAccommodationEstimator",
                    "is_live": False,
                    "is_estimate": True,
                    "tier": tier_label,
                    "nights": nights,
                    "guests": party_size,
                    "amenities": amenities,
                    "booking_url": booking_url,
                    "notes": "Estimated stay rate calibrated to trip budget and nights. Verify live pricing before booking.",
                },
            }

        value_type = "guesthouse" if recommended_type != "apartment" else "hostel"
        upscale_type = "resort" if recommended_type != "resort" else "hotel"

        options = [
            _build_option(
                name=f"{city} Riverside Urban {value_type.title()}",
                stay_type=value_type,
                multiplier=0.72,
                lat_offset=-0.0045,
                lon_offset=0.0048,
                address=f"Riverside District, {location_suffix}",
                rating=4.4,
                amenities=["Wi-Fi", "Self check-in", "Walkable transit", "Kitchenette"],
                selected=False,
                tier_label="value",
            ),
            _build_option(
                name=f"{city} Central Heritage {recommended_type.title()}",
                stay_type=recommended_type,
                multiplier=0.95,
                lat_offset=0.0018,
                lon_offset=-0.0022,
                address=f"Historic Center Avenue, {location_suffix}",
                rating=4.7,
                amenities=["Wi-Fi", "Breakfast option", "24/7 Front desk", "Luggage storage"],
                selected=True,
                tier_label="recommended",
            ),
            _build_option(
                name=f"Grand Panorama {city} {upscale_type.title()}",
                stay_type=upscale_type,
                multiplier=1.35,
                lat_offset=0.0052,
                lon_offset=0.0036,
                address=f"Parkview Promenade, {location_suffix}",
                rating=4.9,
                amenities=["Wi-Fi", "Spa & Lounge", "Concierge", "Airport shuttle"],
                selected=False,
                tier_label="upscale",
            ),
        ]

        duration_ms = max(1, int(time.perf_counter() * 1000) - started_ms)
        return AgentExecutionResult(
            agent_role=self.role,
            status="completed",
            output={
                "accommodations": options,
                "count": len(options),
            },
            execution_duration_ms=duration_ms,
            model_invoked=False,
            model_identifier="RoamlyAccommodationEstimator",
        )
