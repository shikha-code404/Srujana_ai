from fastapi import APIRouter, HTTPException

from app.api.deps import DbSession
from app.repositories import chargers as chargers_repo
from app.schemas.station import ChargerOut

router = APIRouter()


@router.get("/{charger_id}", response_model=ChargerOut)
def get_charger(charger_id: int, db: DbSession) -> ChargerOut:
    charger = chargers_repo.get_charger(db, charger_id)
    if charger is None:
        raise HTTPException(404, "Charger not found")
    return ChargerOut.model_validate(charger)
