from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models import OperatorStationAssignment, Station


def manages(db: Session, user_id: int, station: Station) -> bool:
    found = db.scalar(
        select(OperatorStationAssignment.user_id).where(
            OperatorStationAssignment.user_id == user_id,
            OperatorStationAssignment.station_id == station.id,
        )
    )
    return station.is_active and found is not None


def stations_for(db: Session, user_id: int) -> list[Station]:
    stmt = (
        select(Station)
        .join(OperatorStationAssignment, OperatorStationAssignment.station_id == Station.id)
        .where(OperatorStationAssignment.user_id == user_id, Station.is_active)
        .order_by(Station.corridor_km.nulls_last(), Station.name)
        .options(selectinload(Station.chargers))
    )
    return list(db.scalars(stmt))
