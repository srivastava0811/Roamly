import time
from typing import Dict, Any, List
from app.agents.base import BaseAgent, AgentRole, AgentExecutionResult
from app.core.llm import GeminiClient


class ItineraryPlannerAgent(BaseAgent):
    """
    AI Agent that constructs geographically optimized daily schedules and activities
    grounded in real weather forecasts and destination constraints.
    """

    def __init__(self):
        super().__init__(
            role=AgentRole.ITINERARY_ROUTING,
            name="Itinerary and Routing Agent",
            description="Constructs geographically optimized daily schedules and activities.",
        )
        self.llm = GeminiClient()

    @staticmethod
    def _build_prompt(state: Dict[str, Any]) -> str:
        origin_city = state.get("origin_city")
        city = state.get("destination_city", "Unknown")
        country = state.get("destination_country", "Unknown")
        start_date = state.get("start_date")
        end_date = state.get("end_date")
        party_size = state.get("party_size", 1)
        children_count = state.get("children_count", 0)
        children_ages = state.get("children_ages", [])
        budget = state.get("total_budget", 1000.0)
        currency = state.get("currency", "USD")
        weather = state.get("weather_summary", [])
        preferences = state.get("preferences", {})
        discovered_places = state.get("discovered_places", [])

        dietary = preferences.get("dietary_preferences", [])
        accessibility = preferences.get("accessibility_needs", [])
        pace = preferences.get("pace", "balanced")

        children_line = (
            f"- Children: {children_count} (ages: {children_ages})"
            if children_count > 0
            else "- Children: None (adults only)"
        )
        origin_line = f"- Departure City: {origin_city}\n" if origin_city else ""

        return f"""You are an expert travel itinerary planner for Roamly.
Create a realistic, geographically logical day-by-day travel itinerary for:
{origin_line}- Destination: {city}, {country}
- Dates: {start_date} to {end_date}
- Travelers: {party_size} people total
{children_line}
- Travel Pace: {pace}
- Dietary Requirements: {dietary}
- Accessibility Needs: {accessibility}
- Total Budget: {budget} {currency}
- Traveler Preferences: {preferences}
- Discovered Real Landmarks/POIs: {discovered_places}
- Weather Forecast: {weather}

Instructions:
- Use real named landmarks, museums, neighborhoods, and dining spots in {city} (including discovered POIs where relevant).
- Tailor activities and pacing for children ages when children are present, respect dietary restrictions for dining slots, and respect accessibility needs.
- Ensure each day has a distinct theme and 3 unique, varied activities without repeating venues across days.
- Keep each activity description concise (1 sentence).
- Adapt outdoor/indoor suggestions to the weather forecast when live data is present.

Return ONLY valid JSON matching this exact structure:
{{
  "days": [
    {{
      "day_number": 1,
      "date": "YYYY-MM-DD",
      "theme_title": "Short engaging day theme",
      "activities": [
        {{
          "name": "Activity name",
          "category": "sightseeing",
          "description": "1-2 sentence description",
          "start_time": "09:30",
          "end_time": "11:30",
          "duration_minutes": 120,
          "location_name": "Specific venue or address",
          "latitude": 48.8566,
          "longitude": 2.3522,
          "estimated_cost": {{"amount": 25.0, "currency": "{currency}"}},
          "booking_required": false,
          "order_index": 0
        }}
      ]
    }}
  ]
}}"""

    async def execute(self, state: Dict[str, Any]) -> AgentExecutionResult:
        start_ms = int(time.time() * 1000)
        prompt = self._build_prompt(state)

        days, model_invoked, model_name = await self.llm.generate_structured_itinerary(
            prompt=prompt,
            context=state,
        )
        duration_ms = max(1, int(time.time() * 1000) - start_ms)

        return AgentExecutionResult(
            agent_role=self.role,
            status="completed",
            output={"itinerary_days": days},
            execution_duration_ms=duration_ms,
            model_invoked=model_invoked,
            model_identifier=model_name,
        )
