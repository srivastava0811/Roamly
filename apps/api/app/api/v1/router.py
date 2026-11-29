from fastapi import APIRouter
from app.api.v1.endpoints import (
    trips,
    itineraries,
    weather,
    places,
    agents,
    users,
    explore,
    inspirations,
)

api_v1_router = APIRouter(prefix="/api/v1")
api_v1_router.include_router(users.router)
api_v1_router.include_router(explore.router)
api_v1_router.include_router(inspirations.router)
api_v1_router.include_router(trips.router)
api_v1_router.include_router(itineraries.router)
api_v1_router.include_router(weather.router)
api_v1_router.include_router(places.router)
api_v1_router.include_router(agents.router)
