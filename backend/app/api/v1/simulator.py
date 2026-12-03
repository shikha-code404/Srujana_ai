"""Tells the simulator which chargers exist in the dev or private pilot environment."""

import secrets
from typing import Annotated

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select

from app.api.deps import DbSession
from app.core.config import get_settings
from app.models import Charger

router = APIRouter()


class SimCharger(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    ocpp_id: str
    power_kw: float


@router.get("/chargers", response_model=list[SimCharger])
def chargers(db: DbSession, x_sim_token: Annotated[str, Header()] = "") -> list[Charger]:
    settings = get_settings()
    expected = settings.SIM_TOKEN.get_secret_value() if settings.SIM_TOKEN else ""
    if settings.ENV not in {"dev", "pilot"} or not expected:
        raise HTTPException(404, "Not found")
    if not secrets.compare_digest(x_sim_token.encode(), expected.encode()):
        raise HTTPException(401, "Wrong simulator token")
    return list(db.scalars(select(Charger).order_by(Charger.id)))
