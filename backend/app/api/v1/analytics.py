from fastapi import APIRouter, Depends

from app.api.deps import DbSession, require_role
from app.models.enums import Role
from app.schemas.analytics import ForecastSeries, PlannerStation, SiteRecommendation
from app.services import planner

router = APIRouter(dependencies=[Depends(require_role(Role.PLANNER, Role.ADMIN))])


@router.get("/registrations")
def registration_forecasts(db: DbSession) -> list[ForecastSeries]:
    return planner.registration_series(db)


@router.get("/recommendations")
def site_recommendations(db: DbSession) -> list[SiteRecommendation]:
    return planner.recommendations(db)


@router.get("/stations")
def existing_chargers(db: DbSession) -> list[PlannerStation]:
    return planner.charger_map(db)
