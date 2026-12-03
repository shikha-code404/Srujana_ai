from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Charger, Station


def get_charger(db: Session, charger_id: int) -> Charger | None:
    """A charger at an active station, or None."""
    return db.scalar(
        select(Charger).join(Station).where(Charger.id == charger_id, Station.is_active)
    )
