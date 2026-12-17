"""Shared questions about whether a charger can be used."""

from datetime import datetime

from sqlalchemy import DateTime, func, select
from sqlalchemy.dialects.postgresql import Range
from sqlalchemy.orm import Session

from app.core import clock
from app.core.rules import rules
from app.models import Charger, ChargingSession, Reservation
from app.models.enums import ChargerStatus, ReservationStatus

ACTIVE = (ReservationStatus.BOOKED, ReservationStatus.CHECKED_IN)
UNUSABLE = (ChargerStatus.FAULTY, ChargerStatus.OFFLINE)


def slot_start():
    return func.lower(Reservation.slot, type_=DateTime(timezone=True))


def slot_end():
    return func.upper(Reservation.slot, type_=DateTime(timezone=True))


def lock_charger(db: Session, charger_id: int) -> Charger:
    """Row lock held until the transaction (or savepoint) ends.

    Bookings and walk-ins both take it: the exclusion constraint only covers
    reservations, so this is what stops a walk-in racing a booking.
    """
    db.flush()  # populate_existing below would otherwise overwrite unsaved changes
    return db.execute(
        select(Charger)
        .where(Charger.id == charger_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one()


def open_session(db: Session, charger_id: int) -> ChargingSession | None:
    return db.scalar(
        select(ChargingSession).where(
            ChargingSession.charger_id == charger_id, ChargingSession.ended_at.is_(None)
        )
    )


def protected_until(session: ChargingSession) -> datetime | None:
    """Last instant blocked by an open session, including the walk-in turnaround."""
    end = session.expected_end_at
    if end is None or end <= clock.now():
        return None  # Unknown or overdue. Require actual closure and bay clearance.
    return end + rules.walkin_buffer if session.is_walk_in else end


def is_free_for_slot(db: Session, charger: Charger, start: datetime, end: datetime) -> bool:
    if charger.status in UNUSABLE:
        return False
    session = open_session(db, charger.id)
    if charger.bay_occupied_since and session is None:
        # A finished transaction does not prove that the driver has unplugged and left.
        return False
    overlapping = db.scalar(
        select(Reservation.id)
        .where(
            Reservation.charger_id == charger.id,
            Reservation.status.in_(ACTIVE),
            Reservation.slot.overlaps(Range(start, end)),
        )
        .limit(1)
    )
    if overlapping is not None:
        return False
    if session is None:
        return True
    until = protected_until(session)
    return until is not None and until <= start


def next_reservation(db: Session, charger_id: int, after: datetime) -> Reservation | None:
    """The next active reservation that has not finished at `after`."""
    return db.scalar(
        select(Reservation)
        .where(
            Reservation.charger_id == charger_id,
            Reservation.status.in_(ACTIVE),
            slot_end() > after,
        )
        .order_by(slot_start())
        .limit(1)
    )
