from datetime import datetime

from sqlalchemy import select

from app.core.clock import IST
from app.models import Charger, Payment, Station, User
from app.models.enums import Connector
from app.services import booking


def at(hour: int, minute: int = 0) -> datetime:
    """A time on the test day, in IST (24-hour clock)."""
    return datetime(2027, 1, 15, hour, minute, tzinfo=IST)


class FakeClock:
    def __init__(self) -> None:
        self.moment = at(14, 0)

    def __call__(self) -> datetime:
        return self.moment

    def set(self, hour: int, minute: int = 0) -> None:
        self.moment = at(hour, minute)


def user(db, email: str) -> User:
    return db.scalar(select(User).where(User.email == email))


def station(db, short_name: str) -> Station:
    return db.scalar(select(Station).where(Station.short_name == short_name))


def charger(db, code: str, short_name: str) -> Charger:
    return db.scalar(
        select(Charger).join(Station).where(Station.short_name == short_name, Charger.code == code)
    )


def book(db, short_name, slot, email="rahul@demo", connector=Connector.CCS2):
    return booking.create(db, user(db, email), station(db, short_name).id, connector, slot)


def payment_status(db, reservation) -> str:
    db.flush()
    return db.scalar(select(Payment.status).where(Payment.reservation_id == reservation.id)).value
