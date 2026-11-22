import json
import httpx
from datetime import date, timedelta
from typing import Dict, Any, List
from app.core.config import settings
from app.core.logging import logger


class GeminiClient:
    """
    Lightweight async client for Google Gemini REST API using httpx.
    Tries multiple Flash model candidates on transient upstream errors (e.g. 503)
    and falls back to a deterministic structured generator when offline or in test mode.
    """

    MODEL_CANDIDATES = [
        "gemini-3.1-flash-lite",
        "gemini-3-flash-preview",
        "gemini-3.5-flash-lite",
    ]
    MODEL_NAME = MODEL_CANDIDATES[0]
    BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"

    async def generate_structured_itinerary(
        self,
        prompt: str,
        context: Dict[str, Any],
    ) -> tuple[List[Dict[str, Any]], bool, str]:
        """
        Generates a list of itinerary days with nested activities.
        Returns: (itinerary_days_list, model_invoked_bool, model_identifier_str)
        """
        api_key = settings.gemini_api_key.strip() if settings.gemini_api_key else ""
        if not api_key or settings.provider_mode == "mock" or settings.roamly_env == "test":
            return self._fallback_itinerary(context), False, "deterministic-fallback"

        payload = {
            "contents": [
                {
                    "parts": [{"text": prompt}]
                }
            ],
            "generationConfig": {
                "temperature": 0.4,
                "responseMimeType": "application/json",
            },
        }

        preferred = settings.gemini_model.strip() if settings.gemini_model else ""
        candidates_order = []
        if preferred:
            candidates_order.append(preferred)
        for m in self.MODEL_CANDIDATES:
            if m not in candidates_order:
                candidates_order.append(m)

        async with httpx.AsyncClient(timeout=45.0) as client:
            for model_name in candidates_order:
                url = f"{self.BASE_URL}/{model_name}:generateContent"
                try:
                    response = await client.post(
                        url,
                        params={"key": api_key},
                        json=payload,
                    )
                    response.raise_for_status()
                    data = response.json()

                    candidates = data.get("candidates", [])
                    if not candidates:
                        logger.warning(f"Gemini model '{model_name}' returned no candidates; trying next.")
                        continue

                    parts = candidates[0].get("content", {}).get("parts", [])
                    raw_text = next(
                        (
                            part.get("text", "{}")
                            for part in reversed(parts)
                            if not part.get("thought") and part.get("text")
                        ),
                        "{}",
                    )
                    parsed = json.loads(raw_text)
                    days = parsed.get("days", parsed if isinstance(parsed, list) else [])
                    if not days:
                        logger.warning(f"Gemini model '{model_name}' returned empty days; trying next.")
                        continue

                    return days, True, model_name
                except Exception as exc:
                    logger.warning(f"Gemini model '{model_name}' failed ({exc}); trying next candidate.")
                    continue

        logger.warning("All Gemini model candidates failed; falling back to deterministic itinerary.")
        return self._fallback_itinerary(context), False, "deterministic-fallback"

    @staticmethod
    def _fallback_itinerary(context: Dict[str, Any]) -> List[Dict[str, Any]]:
        """Deterministic fallback generator grounded in discovered places and varied day templates."""
        city = context.get("destination_city", "Destination")
        country = context.get("destination_country", "")
        start_str = context.get("start_date", date.today().isoformat())
        end_str = context.get("end_date", start_str)
        lat = float(context.get("latitude", 48.8566))
        lon = float(context.get("longitude", 2.3522))
        currency = context.get("currency", "USD")

        start_dt = date.fromisoformat(str(start_str))
        end_dt = date.fromisoformat(str(end_str))
        num_days = max(1, min((end_dt - start_dt).days + 1, 14))
        weather_list = context.get("weather_summary", [])
        discovered_places: List[Dict[str, Any]] = context.get("discovered_places", []) or []

        themes = [
            f"Historic Heart & Iconic Landmarks of {city}",
            f"Cultural Gems, Museums & Local Neighborhoods in {city}",
            f"Scenic Views, Parks & Culinary Tasting in {city}",
            f"Artisan Markets & Hidden Alleys of {city}",
            f"Waterfront Strolls & Panoramic Sunset in {city}",
            f"Contemporary Districts, Galleries & Design in {city}",
            f"Heritage Shrines, Architecture & Nightlife in {city}",
        ]

        morning_pool = [
            (f"Walking Tour of {city} Historic Quarter", "sightseeing", f"{city} Old Town"),
            (f"{city} Morning Architecture & Heritage Walk", "sightseeing", f"{city} Central Square"),
            (f"Botanical Gardens & Morning Park Promenade", "outdoor_adventure", f"{city} City Park"),
            (f"{city} Waterfront & Bridge Observation Walk", "sightseeing", f"{city} Harbor District"),
            (f"Morning Temple & Monumental Grounds Visit", "culture", f"{city} Heritage District"),
        ]
        dining_pool = [
            (f"Regional Street Food & Central Market Lunch", "dining", f"{city} Central Market"),
            (f"Neighborhood Artisan Bistro Tasting", "dining", f"{city} Arts Quarter"),
            (f"Riverside Café & Local Pastry Experience", "dining", f"{city} Riverside Promenade"),
            (f"Historic Hallway Eatery & Traditional Lunch", "dining", f"{city} Merchant Lane"),
            (f"Chef's Casual Counter Lunch in {city}", "dining", f"{city} Mid-Town"),
        ]
        afternoon_pool = [
            (f"{city} National Museum & Cultural Galleries", "culture", f"{city} Museum District"),
            (f"Contemporary Art Pavilion & Skyline Deck", "culture", f"{city} Civic Center"),
            (f"Craft Workshops & Independent Bookshops Walk", "shopping", f"{city} Creative Corridor"),
            (f"Botanical Conservatory & Hilltop Overlook", "outdoor_adventure", f"{city} Panorama Point"),
            (f"Evening Heritage District & Conservatory Tour", "culture", f"{city} Cultural Quarter"),
        ]

        days_output: List[Dict[str, Any]] = []
        place_count = len(discovered_places)

        for idx in range(num_days):
            current_date = start_dt + timedelta(days=idx)
            day_num = idx + 1
            theme = themes[idx % len(themes)]
            weather_info = weather_list[idx] if idx < len(weather_list) else {
                "weather_condition": "Estimate (Live accurate data not available yet)",
                "temp_max_celsius": 20.0,
                "temp_min_celsius": 12.0,
                "precipitation_probability": 20,
                "is_estimate": True,
            }

            m_tpl = morning_pool[idx % len(morning_pool)]
            d_tpl = dining_pool[idx % len(dining_pool)]
            a_tpl = afternoon_pool[idx % len(afternoon_pool)]

            p_morning = discovered_places[(idx * 2) % place_count] if place_count else None
            p_afternoon = discovered_places[(idx * 2 + 1) % place_count] if place_count else None

            m_name = f"Visit {p_morning['name']}" if p_morning and p_morning.get("name") else m_tpl[0]
            m_loc = str(p_morning.get("address") or m_tpl[2]) if p_morning else m_tpl[2]
            m_lat = float(p_morning.get("latitude", round(lat + 0.005 * (idx + 1), 4))) if p_morning else round(lat + 0.005 * (idx + 1), 4)
            m_lon = float(p_morning.get("longitude", round(lon + 0.005 * (idx + 1), 4))) if p_morning else round(lon + 0.005 * (idx + 1), 4)

            a_name = f"Explore {p_afternoon['name']}" if p_afternoon and p_afternoon.get("name") else a_tpl[0]
            a_loc = str(p_afternoon.get("address") or a_tpl[2]) if p_afternoon else a_tpl[2]
            a_lat = float(p_afternoon.get("latitude", round(lat + 0.008 * (idx + 1), 4))) if p_afternoon else round(lat + 0.008 * (idx + 1), 4)
            a_lon = float(p_afternoon.get("longitude", round(lon - 0.006 * (idx + 1), 4))) if p_afternoon else round(lon - 0.006 * (idx + 1), 4)

            days_output.append(
                {
                    "day_number": day_num,
                    "date": current_date.isoformat(),
                    "theme_title": theme,
                    "weather_summary": weather_info,
                    "activities": [
                        {
                            "name": m_name,
                            "category": m_tpl[1],
                            "description": f"Guided morning visit around {m_loc} in {city}, {country}.",
                            "start_time": "09:30",
                            "end_time": "12:00",
                            "duration_minutes": 150,
                            "location_name": m_loc,
                            "latitude": m_lat,
                            "longitude": m_lon,
                            "estimated_cost": {"amount": 25.0, "currency": currency},
                            "booking_required": False,
                            "order_index": 0,
                        },
                        {
                            "name": d_tpl[0],
                            "category": d_tpl[1],
                            "description": f"Midday local meal and regional specialties near {d_tpl[2]} in {city}.",
                            "start_time": "12:30",
                            "end_time": "14:00",
                            "duration_minutes": 90,
                            "location_name": d_tpl[2],
                            "latitude": round(lat - 0.004 * (idx + 1), 4),
                            "longitude": round(lon + 0.003 * (idx + 1), 4),
                            "estimated_cost": {"amount": 35.0, "currency": currency},
                            "booking_required": False,
                            "order_index": 1,
                        },
                        {
                            "name": a_name,
                            "category": a_tpl[1],
                            "description": f"Afternoon cultural exploration at {a_loc} in {city}.",
                            "start_time": "15:00",
                            "end_time": "17:30",
                            "duration_minutes": 150,
                            "location_name": a_loc,
                            "latitude": a_lat,
                            "longitude": a_lon,
                            "estimated_cost": {"amount": 30.0, "currency": currency},
                            "booking_required": True,
                            "order_index": 2,
                        },
                    ],
                }
            )

        return days_output
