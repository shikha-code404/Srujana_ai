from fastapi import APIRouter, Depends

from app.api.deps import get_current_user
from app.api.v1 import (
    advice,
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
from app.core.config import get_settings

protected = [Depends(get_current_user)] if get_settings().EXHIBITION_MODE else []
api_router = APIRouter()
api_router.include_router(advice.router, tags=["advice"])
api_router.include_router(health.router)
api_router.include_router(rules.router, dependencies=protected)
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(
    stations.router, dependencies=protected, prefix="/stations", tags=["stations"]
)
api_router.include_router(places.router, dependencies=protected, tags=["places"])
api_router.include_router(
    chargers.router, dependencies=protected, prefix="/chargers", tags=["chargers"]
)
api_router.include_router(
    reservations.router, dependencies=protected, prefix="/reservations", tags=["reservations"]
)
api_router.include_router(
    operator.router, dependencies=protected, prefix="/operator", tags=["operator"]
)
api_router.include_router(simulator.router, prefix="/ocpp", tags=["simulator"])
api_router.include_router(
    analytics.router, dependencies=protected, prefix="/analytics", tags=["analytics"]
)

api_router.include_router(trips.router, dependencies=protected, tags=["trips"])
