from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import OperatorUser, Station


def manages(db: Session, user_id: int, station: Station) -> bool:
    found = db.scalar(
        select(OperatorUser.user_id).where(
            OperatorUser.user_id == user_id, OperatorUser.operator_id == station.operator_id
        )
    )
    return found is not None


def stations_for(db: Session, user_id: int) -> list[Station]:
    stmt = (
        select(Station)
        .join(OperatorUser, OperatorUser.operator_id == Station.operator_id)
        .where(OperatorUser.user_id == user_id, Station.is_active)
        .order_by(Station.corridor_km.nulls_last(), Station.name)
        .options(selectinload(Station.chargers))
    )
    return list(db.scalars(stmt))
