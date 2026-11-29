import json
import re
import httpx
from datetime import date, timedelta
from typing import Dict, Any, List, Optional, Tuple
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

    @staticmethod
    def estimate_token_cost_usd(prompt_tokens: int, completion_tokens: int) -> float:
        """Deterministic cost estimate at Flash-Lite baseline ($0.075/1M in, $0.30/1M out)."""
        cost = (max(0, prompt_tokens) * 0.075 + max(0, completion_tokens) * 0.30) / 1_000_000.0
        return round(cost, 6)

    async def _post_gemini_json(
        self,
        content_parts: List[Dict[str, Any]],
        temperature: float = 0.4,
    ) -> Optional[Tuple[Any, str, int, int]]:
        """
        Posts a structured JSON generation request across ordered Gemini candidates.
        Returns (parsed_json, model_name, prompt_tokens, completion_tokens) or None.
        """
        api_key = settings.gemini_api_key.strip() if settings.gemini_api_key else ""
        if not api_key or settings.provider_mode == "mock" or settings.roamly_env == "test":
            return None

        payload = {
            "contents": [{"parts": content_parts}],
            "generationConfig": {
                "temperature": temperature,
                "responseMimeType": "application/json",
            },
        }

        preferred = settings.gemini_model.strip() if settings.gemini_model else ""
        candidates_order: List[str] = []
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
                    usage = data.get("usageMetadata") or {}
                    prompt_tokens = int(usage.get("promptTokenCount") or 0)
                    completion_tokens = int(usage.get("candidatesTokenCount") or 0)
                    return parsed, model_name, prompt_tokens, completion_tokens
                except Exception as exc:
                    logger.warning(f"Gemini model '{model_name}' failed ({exc}); trying next candidate.")
                    continue

        return None

    async def generate_structured_itinerary(
        self,
        prompt: str,
        context: Dict[str, Any],
    ) -> tuple[List[Dict[str, Any]], bool, str]:
        """
        Generates a list of itinerary days with nested activities.
        Returns: (itinerary_days_list, model_invoked_bool, model_identifier_str)
        """
        res = await self._post_gemini_json([{"text": prompt}], temperature=0.4)
        if res is not None:
            parsed, model_name, _, _ = res
            days = parsed.get("days", parsed if isinstance(parsed, list) else []) if isinstance(parsed, dict) else parsed
            if isinstance(days, list) and len(days) > 0:
                return days, True, model_name

        logger.warning("Using deterministic itinerary fallback.")
        return self._fallback_itinerary(context), False, "deterministic-fallback"

    async def extract_inspiration_entities(
        self,
        text_content: str,
        source_meta: Dict[str, Any],
        inline_media: Optional[Dict[str, str]] = None,
    ) -> tuple[Dict[str, Any], bool, str, int, int]:
        """
        Extracts candidate travel destinations, landmarks, restaurants, activities, and interests
        from text metadata or authorized user media uploads.
        Returns: (extracted_dict, model_invoked, model_identifier, prompt_tokens, completion_tokens)
        """
        city_hint = source_meta.get("city_hint") or ""
        source_type = source_meta.get("source_type") or "article"
        title = source_meta.get("title") or ""

        prompt = f"""You are Roamly's travel inspiration analyzer.
Extract ONLY concrete, individual visitable places, landmarks, restaurants, neighborhoods, or bookable activities clearly supported by the provided source content or uploaded media (up to 12 distinct places).
Do NOT invent stops that are not evidenced in the input, and do NOT emit generic interest tags — every item must be a real location the traveler can add to an itinerary day.

Source metadata:
- Platform/Type: {source_type}
- Title: {title}
- User City Hint: {city_hint}

Content / Captions / Notes:
{text_content[:10000]}

Return ONLY valid JSON matching this exact structure:
{{
  "detected_city": "City name or null",
  "detected_country": "Country name or null",
  "summary": "1-2 sentence factual summary of the inspiration source",
  "uncertainty_notes": "Any limitations (or null if complete)",
  "findings": [
    {{
      "category": "landmark | restaurant | activity | neighborhood | destination",
      "name": "Exact place or venue name",
      "city_hint": "City name",
      "country_hint": "Country name",
      "description": "1 sentence explanation of why it was mentioned",
      "source_evidence": "Short quote, chapter timestamp, or visual cue from the source",
      "confidence_score": 0.85,
      "estimated_cost_tier": "free | budget | moderate | upscale"
    }}
  ]
}}"""

        parts: List[Dict[str, Any]] = [{"text": prompt}]
        if inline_media and inline_media.get("mime_type") and inline_media.get("data"):
            parts.append(
                {
                    "inlineData": {
                        "mimeType": inline_media["mime_type"],
                        "data": inline_media["data"],
                    }
                }
            )

        res = await self._post_gemini_json(parts, temperature=0.2)
        if res is not None:
            parsed, model_name, prompt_tokens, completion_tokens = res
            if isinstance(parsed, dict) and isinstance(parsed.get("findings"), list):
                return parsed, True, model_name, prompt_tokens, completion_tokens

        fallback = self._fallback_inspiration_extraction(text_content, source_meta)
        return fallback, False, "deterministic-fallback", 0, 0

    @staticmethod
    def _fallback_inspiration_extraction(
        text_content: str,
        source_meta: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Deterministic heuristic extractor used offline and in test environments."""
        city_hint = str(source_meta.get("city_hint") or "").strip()
        title = str(source_meta.get("title") or "").strip()
        combined = "\n".join(p for p in [title, text_content] if p).strip()

        known_cities = [
            ("Kyoto", "Japan"),
            ("Tokyo", "Japan"),
            ("Paris", "France"),
            ("Rome", "Italy"),
            ("Barcelona", "Spain"),
            ("Lisbon", "Portugal"),
            ("London", "United Kingdom"),
            ("Amsterdam", "Netherlands"),
            ("New York", "United States"),
            ("Singapore", "Singapore"),
            ("Bali", "Indonesia"),
        ]
        detected_city = city_hint or None
        detected_country: Optional[str] = None
        lower_combined = combined.lower()
        for city_name, country_name in known_cities:
            if city_name.lower() in lower_combined:
                detected_city = detected_city or city_name
                detected_country = country_name
                break

        findings: List[Dict[str, Any]] = []
        seen_names: set[str] = set()

        # Match capitalized landmark/venue/restaurant patterns (2 to 5 capitalized words)
        pattern = re.compile(r"\b([A-Z][a-zA-Z0-9'&-]+(?:\s+(?:of|de|del|la|the)?\s*[A-Z][a-zA-Z0-9'&-]+){1,4})\b")
        ignored_prefixes = {
            "Title", "User", "Instagram", "YouTube", "TikTok", "Chapter", "Source",
            "Video", "Watch", "Subscribe", "Follow", "Intro", "Outro", "Sponsored",
        }
        ignored_exact = {
            "travel guide", "best places", "top places", "things to do", "first time",
            "ultimate guide", "watch next", "packing list", "final thoughts", "video chapters",
            "youtube travel video", "youtube creator", "travel vlog", "travel notes snippet",
        }

        def _append_candidate(phrase: str, evidence: str, confidence: float = 0.78) -> None:
            cleaned = " ".join(phrase.split()).strip(" -–—,:;")
            if len(cleaned) < 4:
                return
            first_word = cleaned.split()[0]
            if first_word in ignored_prefixes or cleaned.lower() in ignored_exact:
                return
            if detected_city and cleaned.lower() == detected_city.lower():
                return
            if cleaned.lower() in seen_names:
                return
            seen_names.add(cleaned.lower())

            lower_phrase = cleaned.lower()
            if any(k in lower_phrase for k in ("market", "ramen", "cafe", "bistro", "restaurant", "trattoria", "bar", "food", "bakery")):
                category = "restaurant"
            elif any(k in lower_phrase for k in ("tour", "walk", "cruise", "class", "hike", "cycling", "experience")):
                category = "activity"
            elif any(k in lower_phrase for k in ("district", "quarter", "neighborhood", "alfama", "shibuya", "gion", "shinjuku", "asakusa")):
                category = "neighborhood"
            else:
                category = "landmark"

            findings.append(
                {
                    "category": category,
                    "name": cleaned[:180],
                    "city_hint": detected_city,
                    "country_hint": detected_country,
                    "description": f"Mentioned in source content for {detected_city or 'travel planning'}.",
                    "source_evidence": evidence[:240],
                    "confidence_score": confidence,
                    "estimated_cost_tier": "moderate" if category == "restaurant" else "budget",
                }
            )

        # Pass 1: Explicit timestamped chapters or numbered/bulleted lines (e.g. "01:15 - Senso-ji Temple")
        structured_line_re = re.compile(
            r"^\s*(?:(?:\d{1,2}:)?\d{1,2}:\d{2}|\d{1,2}[.)]|[-*•])\s*(?:[-–—:|]\s*)?(.+)$"
        )
        for raw_line in combined.splitlines():
            line = raw_line.strip()
            if not line:
                continue
            struct_match = structured_line_re.match(line)
            if struct_match:
                item_text = re.sub(r"\([^)]*\)", "", struct_match.group(1)).strip()
                item_part = re.split(r"\s+[-–—|]\s+", item_text)[0].strip()
                if 2 <= len(item_part.split()) <= 6 and item_part[:1].isupper():
                    _append_candidate(item_part, line, confidence=0.82)
            if len(findings) >= 10:
                break

        # Pass 2: Inline capitalized place phrases across all lines
        if len(findings) < 10:
            for raw_line in combined.splitlines():
                line = raw_line.strip()
                if not line:
                    continue
                for match in pattern.finditer(line):
                    _append_candidate(match.group(1), line, confidence=0.78)
                    if len(findings) >= 10:
                        break
                if len(findings) >= 10:
                    break

        # Pass 3: City highlight fallback when a minimal video title had no chapter list offline
        city_highlight_fallbacks = {
            "Kyoto": [
                ("Fushimi Inari Taisha", "landmark"),
                ("Nishiki Market", "restaurant"),
                ("Kiyomizu-dera Temple", "landmark"),
                ("Gion Historic District", "neighborhood"),
            ],
            "Tokyo": [
                ("Senso-ji Temple", "landmark"),
                ("Tsukiji Outer Market", "restaurant"),
                ("Shibuya Crossing & Sky", "landmark"),
                ("Meiji Jingu Shrine", "landmark"),
            ],
            "Paris": [
                ("Louvre Museum", "landmark"),
                ("Le Marais Food Walk", "neighborhood"),
                ("Eiffel Tower & Trocadero", "landmark"),
                ("Montmartre Square", "neighborhood"),
            ],
            "Rome": [
                ("Colosseum & Roman Forum", "landmark"),
                ("Trastevere Culinary Walk", "restaurant"),
                ("Trevi Fountain", "landmark"),
                ("Pantheon Plaza", "landmark"),
            ],
            "Barcelona": [
                ("Sagrada Familia", "landmark"),
                ("La Boqueria Market", "restaurant"),
                ("Gothic Quarter", "neighborhood"),
                ("Park Guell", "landmark"),
            ],
            "Lisbon": [
                ("Alfama Historic District", "neighborhood"),
                ("Pasteis de Belem", "restaurant"),
                ("Belem Tower", "landmark"),
            ],
            "London": [
                ("Borough Market", "restaurant"),
                ("Tower of London", "landmark"),
                ("Covent Garden", "neighborhood"),
            ],
            "New York": [
                ("Central Park Promenade", "landmark"),
                ("Chelsea Market", "restaurant"),
                ("Brooklyn Bridge Walk", "activity"),
            ],
            "Amsterdam": [
                ("Rijksmuseum", "landmark"),
                ("Jordaan Canal District", "neighborhood"),
                ("Foodhallen Amsterdam", "restaurant"),
            ],
            "Singapore": [
                ("Gardens by the Bay", "landmark"),
                ("Maxwell Food Centre", "restaurant"),
                ("Marina Bay Waterfront", "neighborhood"),
            ],
            "Bali": [
                ("Ubud Sacred Monkey Forest", "landmark"),
                ("Tegallalang Rice Terrace", "landmark"),
                ("Seminyak Beachfront Dining", "restaurant"),
            ],
        }
        if not findings and detected_city and detected_city in city_highlight_fallbacks:
            for spot_name, spot_cat in city_highlight_fallbacks[detected_city]:
                findings.append(
                    {
                        "category": spot_cat,
                        "name": spot_name,
                        "city_hint": detected_city,
                        "country_hint": detected_country,
                        "description": f"Popular {detected_city} {spot_cat} matched to video topic.",
                        "source_evidence": f"Suggested highlight for {detected_city} video ({title or 'source'})",
                        "confidence_score": 0.65,
                        "estimated_cost_tier": "moderate" if spot_cat == "restaurant" else "budget",
                    }
                )

        if not findings and source_meta.get("inline_media"):
            findings.append(
                {
                    "category": "landmark",
                    "name": f"{detected_city or 'Travel'} Photo Spot",
                    "city_hint": detected_city or "Kyoto",
                    "country_hint": detected_country,
                    "description": "Visual travel landmark from uploaded media (offline heuristic fallback).",
                    "source_evidence": f"Uploaded file: {source_meta.get('title') or 'media'}",
                    "confidence_score": 0.65,
                    "estimated_cost_tier": "budget",
                }
            )

        return {
            "detected_city": detected_city,
            "detected_country": detected_country,
            "summary": (
                f"Extracted {len(findings)} candidate items from {source_meta.get('source_type', 'source')}."
            ),
            "uncertainty_notes": source_meta.get("uncertainty_notes"),
            "findings": findings,
        }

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
        approved_inspirations: List[Dict[str, Any]] = context.get("approved_inspirations", []) or []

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

        # Distribute user-approved inspiration stops across days as additions
        extra_slots = [("17:30", "19:00"), ("19:30", "21:00"), ("11:15", "12:00")]
        inspirations_by_day: Dict[int, List[Dict[str, Any]]] = {i: [] for i in range(num_days)}
        for insp_idx, insp in enumerate(approved_inspirations):
            inspirations_by_day[insp_idx % num_days].append(insp)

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

            day_activities: List[Dict[str, Any]] = [
                {
                    "name": m_name,
                    "category": m_tpl[1],
                    "description": f"Guided morning visit around {m_loc} in {city}, {country}.",
                    "start_time": "09:30",
                    "end_time": "11:30",
                    "duration_minutes": 120,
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
                    "start_time": "12:15",
                    "end_time": "13:45",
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
                    "start_time": "14:15",
                    "end_time": "15:45",
                    "duration_minutes": 90,
                    "location_name": a_loc,
                    "latitude": a_lat,
                    "longitude": a_lon,
                    "estimated_cost": {"amount": 30.0, "currency": currency},
                    "booking_required": True,
                    "order_index": 2,
                },
                {
                    "name": f"Afternoon Café & Rest Break in {city}",
                    "category": "relaxation",
                    "description": f"Unhurried café stop and rest break to recharge in {city}.",
                    "start_time": "16:00",
                    "end_time": "17:00",
                    "duration_minutes": 60,
                    "location_name": f"{city} Neighborhood Café District",
                    "latitude": round(lat + 0.002 * (idx + 1), 4),
                    "longitude": round(lon - 0.002 * (idx + 1), 4),
                    "estimated_cost": {"amount": 12.0, "currency": currency},
                    "booking_required": False,
                    "order_index": 3,
                },
            ]

            for add_idx, insp in enumerate(inspirations_by_day.get(idx, [])):
                slot = extra_slots[add_idx % len(extra_slots)]
                insp_cat = str(insp.get("category") or "sightseeing").lower()
                mapped_cat = (
                    "dining"
                    if insp_cat == "restaurant"
                    else "outdoor_adventure"
                    if insp_cat == "activity"
                    else "sightseeing"
                )
                day_activities.append(
                    {
                        "name": str(insp.get("name") or f"{city} Highlight"),
                        "category": mapped_cat,
                        "description": f"Added from your approved inspiration ({insp.get('source_evidence') or 'video pick'}).",
                        "start_time": slot[0],
                        "end_time": slot[1],
                        "duration_minutes": 90,
                        "location_name": str(insp.get("address") or city),
                        "latitude": float(insp.get("latitude", lat)),
                        "longitude": float(insp.get("longitude", lon)),
                        "estimated_cost": {"amount": 25.0, "currency": currency},
                        "booking_required": False,
                        "order_index": len(day_activities),
                    }
                )

            days_output.append(
                {
                    "day_number": day_num,
                    "date": current_date.isoformat(),
                    "theme_title": theme,
                    "weather_summary": weather_info,
                    "activities": day_activities,
                }
            )

        return days_output
