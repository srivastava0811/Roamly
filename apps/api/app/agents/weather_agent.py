import time
from datetime import date
from typing import Any, Dict, List

from app.agents.base import AgentExecutionResult, AgentRole, BaseAgent
from app.core.config import settings
from app.core.logging import logger
from app.providers.weather.mock import MockWeatherProvider
from app.providers.weather.open_meteo import OpenMeteoWeatherProvider


class WeatherWardrobeAgent(BaseAgent):
    """Fetches weather forecasts (Open-Meteo or mock fallback) and synthesizes wardrobe packing lists."""

    def __init__(self) -> None:
        super().__init__(
            role=AgentRole.WEATHER_WARDROBE,
            name="Weather and Wardrobe Agent",
            description="Analyzes weather forecasts and synthesizes climate-appropriate packing lists.",
        )

    async def execute(self, state: Dict[str, Any]) -> AgentExecutionResult:
        started_ms = int(time.perf_counter() * 1000)
        latitude = float(state.get("latitude", 0.0))
        longitude = float(state.get("longitude", 0.0))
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

        use_mock = settings.provider_mode == "mock" or settings.roamly_env == "test"
        result = None

        if not use_mock:
            try:
                live_provider = OpenMeteoWeatherProvider()
                result = await live_provider.get_forecast(
                    latitude=latitude,
                    longitude=longitude,
                    start_date=start_dt,
                    end_date=end_dt,
                )
            except Exception as exc:
                logger.warning(
                    f"Open-Meteo weather fetch failed ({exc}); falling back to MockWeatherProvider."
                )
                result = None

        if result is None or not result.data:
            mock_provider = MockWeatherProvider()
            result = await mock_provider.get_forecast(
                latitude=latitude,
                longitude=longitude,
                start_date=start_dt,
                end_date=end_dt,
            )

        weather_days: List[Dict[str, Any]] = []
        packing_seen: set[str] = set()
        packing_list: List[str] = []

        for day_forecast in result.data:
            weather_days.append(
                {
                    "forecast_date": day_forecast.forecast_date.isoformat(),
                    "temp_max_celsius": day_forecast.temp_max_celsius,
                    "temp_min_celsius": day_forecast.temp_min_celsius,
                    "weather_condition": day_forecast.weather_condition,
                    "precipitation_probability": day_forecast.precipitation_probability,
                    "uv_index": day_forecast.uv_index,
                    "clothing_recommendations": day_forecast.clothing_recommendations,
                    "is_estimate": day_forecast.is_estimate,
                    "estimate_note": day_forecast.estimate_note,
                }
            )
            for item in day_forecast.clothing_recommendations:
                if item not in packing_seen:
                    packing_seen.add(item)
                    packing_list.append(item)

        duration_ms = max(1, int(time.perf_counter() * 1000) - started_ms)
        return AgentExecutionResult(
            agent_role=self.role,
            status="completed",
            output={
                "weather_days": weather_days,
                "packing_list": packing_list,
                "is_live": bool(result.provenance.is_live),
            },
            execution_duration_ms=duration_ms,
            model_invoked=False,
            model_identifier=result.provenance.provider_name,
        )
