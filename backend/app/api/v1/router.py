from fastapi import APIRouter

from app.api.v1 import analytics, bookings, health, operators, stations

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(stations.router, prefix="/stations", tags=["stations"])
api_router.include_router(bookings.router, prefix="/bookings", tags=["bookings"])
api_router.include_router(operators.router, prefix="/operators", tags=["operators"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["analytics"])
