from dataclasses import dataclass
from datetime import datetime, timedelta
from math import ceil

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.models import Charger, ChargingSession, Reservation


@dataclass
class Schedule:
    intervals: list[tuple[datetime, datetime]]
    known: bool = True

    def wait(self, arrival: datetime, duration: int) -> int | None:
        if not self.known:
            return None
        start = arrival
        for begins, ends in sorted(self.intervals):
            if ends <= start:
                continue
            if begins >= start + timedelta(minutes=duration):
                break
            start = max(start, ends)
        minutes = ceil((start - arrival).total_seconds() / 60)
        return minutes if minutes <= 240 else None


def load_schedules(db: Session, chargers: list[Charger]) -> dict[int, Schedule]:
    """Fetch a whole route in two queries; evaluate candidate itineraries in memory."""
    ids = [c.id for c in chargers]
    opened = {
        s.charger_id: s
        for s in db.scalars(
            select(ChargingSession).where(
                ChargingSession.charger_id.in_(ids), ChargingSession.ended_at.is_(None)
            )
        )
    }
    result = {}
    for charger in chargers:
        session = opened.get(charger.id)
        known = charger.status not in ("faulty", "offline", "occupied")
        intervals = []
        if session:
            if session.expected_end_at is None or session.expected_end_at < clock.now():
                known = False
            else:
                intervals.append((session.started_at, session.expected_end_at))
        elif charger.bay_occupied_since or charger.status == "charging":
            known = False
        result[charger.id] = Schedule(intervals, known)
    for reservation in db.scalars(
        select(Reservation).where(
            Reservation.charger_id.in_(ids), Reservation.status.in_(["booked", "checked_in"])
        )
    ):
        result[reservation.charger_id].intervals.append(
            (reservation.slot.lower, reservation.slot.upper)
        )
    return result


def wait_minutes(db: Session, charger: Charger, arrival: datetime, duration: int) -> int | None:
    return load_schedules(db, [charger])[charger.id].wait(arrival, duration)
