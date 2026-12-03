from fastapi import APIRouter

from app.api.v1 import analytics, auth, bookings, chargers, health, operators, stations

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(stations.router, prefix="/stations", tags=["stations"])
api_router.include_router(chargers.router, prefix="/chargers", tags=["chargers"])
api_router.include_router(bookings.router, prefix="/bookings", tags=["bookings"])
api_router.include_router(operators.router, prefix="/operators", tags=["operators"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["analytics"])
