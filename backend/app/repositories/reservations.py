from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Charger, Payment, Reservation, Station
from app.services.availability import slot_start


def _query():
    return (
        select(Reservation, Charger, Station, Payment.status)
        .join(Charger, Charger.id == Reservation.charger_id)
        .join(Station, Station.id == Charger.station_id)
        .outerjoin(Payment, Payment.reservation_id == Reservation.id)
    )


def get_row(db: Session, reservation_id: int):
    return db.execute(_query().where(Reservation.id == reservation_id)).one()


def list_for_user(db: Session, user_id: int):
    stmt = _query().where(Reservation.user_id == user_id).order_by(slot_start().desc())
    return db.execute(stmt).all()
