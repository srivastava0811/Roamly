import time
from typing import Any, Dict, List

from app.agents.base import AgentExecutionResult, AgentRole, BaseAgent
from app.core.config import settings
from app.core.logging import logger
from app.providers.places import MockPlacesProvider, NominatimPlacesProvider


class DestinationDiscoveryAgent(BaseAgent):
    """Discovers and grounds local attractions, parks, and dining highlights via Places providers."""

    def __init__(self) -> None:
        super().__init__(
            role=AgentRole.DESTINATION_DISCOVERY,
            name="Destination Discovery Agent",
            description="Performs budget-first destination discovery and interest-based matching.",
        )

    async def execute(self, state: Dict[str, Any]) -> AgentExecutionResult:
        started_ms = int(time.perf_counter() * 1000)
        city = str(state.get("city", "")).strip()
        interests = [str(i).lower() for i in (state.get("interests") or [])]
        limit = int(state.get("limit", 12))

        use_mock = settings.provider_mode == "mock" or settings.roamly_env == "test"
        collected: List[Dict[str, Any]] = []
        seen_names: set[str] = set()
        provider_name = "MockPlacesProvider"

        if use_mock:
            res = await MockPlacesProvider().search_places("attractions", city, limit=limit)
            for p in res.data:
                if p.name not in seen_names:
                    seen_names.add(p.name)
                    collected.append(
                        {
                            "name": p.name,
                            "category": p.category,
                            "address": p.address,
                            "latitude": p.latitude,
                            "longitude": p.longitude,
                        }
                    )
        else:
            provider = NominatimPlacesProvider()
            provider_name = "NominatimPlacesProvider"
            queries: List[str] = ["museum", "park", "restaurant"]
            if any("art" in i or "museum" in i for i in interests):
                queries.insert(0, "art gallery")
            elif any("hik" in i or "nature" in i for i in interests):
                queries.insert(0, "nature reserve")

            for query in queries:
                if len(collected) >= limit:
                    break
                try:
                    res = await provider.search_places(query=query, city=city, limit=5)
                    for p in res.data:
                        if p.name not in seen_names:
                            seen_names.add(p.name)
                            collected.append(
                                {
                                    "name": p.name,
                                    "category": p.category,
                                    "address": p.address,
                                    "latitude": p.latitude,
                                    "longitude": p.longitude,
                                }
                            )
                        if len(collected) >= limit:
                            break
                except Exception as exc:
                    logger.warning(f"Place grounding query '{query}' in '{city}' failed: {exc}")

        duration_ms = max(1, int(time.perf_counter() * 1000) - started_ms)
        return AgentExecutionResult(
            agent_role=self.role,
            status="completed",
            output={
                "places": collected,
                "places_count": len(collected),
            },
            execution_duration_ms=duration_ms,
            model_invoked=False,
            model_identifier=provider_name,
        )
