from datetime import datetime, timedelta
from math import ceil

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Charger, ChargingSession, Reservation


def wait_minutes(db: Session, charger: Charger, arrival: datetime, duration: int) -> int | None:
    """Earliest gap using recorded sessions and reservations, bounded to four hours."""
    if charger.status in ("faulty", "offline"):
        return None
    intervals = []
    session = db.scalar(
        select(ChargingSession).where(
            ChargingSession.charger_id == charger.id, ChargingSession.ended_at.is_(None)
        )
    )
    if session is not None:
        if session.expected_end_at is None or session.expected_end_at < arrival:
            return None
        intervals.append((session.started_at, session.expected_end_at))
    elif charger.status == "charging":
        return None
    reservations = db.scalars(
        select(Reservation).where(
            Reservation.charger_id == charger.id,
            Reservation.status.in_(["booked", "checked_in"]),
        )
    ).all()
    intervals.extend((r.slot.lower, r.slot.upper) for r in reservations)
    start = arrival
    for begins, ends in sorted(intervals):
        if ends <= start:
            continue
        if begins >= start + timedelta(minutes=duration):
            break
        start = max(start, ends)
    wait = ceil((start - arrival).total_seconds() / 60)
    return wait if wait <= 240 else None
