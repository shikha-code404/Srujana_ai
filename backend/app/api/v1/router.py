from fastapi import APIRouter

from app.api.v1 import (
    analytics,
    auth,
    chargers,
    health,
    operator,
    places,
    reservations,
    rules,
    simulator,
    stations,
    trips,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(rules.router)
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(stations.router, prefix="/stations", tags=["stations"])
api_router.include_router(places.router, tags=["places"])
api_router.include_router(chargers.router, prefix="/chargers", tags=["chargers"])
api_router.include_router(reservations.router, prefix="/reservations", tags=["reservations"])
api_router.include_router(operator.router, prefix="/operator", tags=["operator"])
api_router.include_router(simulator.router, prefix="/ocpp", tags=["simulator"])
api_router.include_router(analytics.router, prefix="/analytics", tags=["analytics"])

api_router.include_router(trips.router, tags=["trips"])
