"""Walk-ins and early use: charge now only if it ends well before the next booking."""

import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.core import clock
from app.core.rules import rules
from app.models import Charger, ChargingSession, Station
from app.models.enums import ChargerStatus, Connector
from app.services import availability, events, sessions


def predicted_minutes(energy_kwh: float, power_kw: float) -> int:
    minutes = energy_kwh / power_kw * 60 * rules.walkin_time_factor
    # Rounding first stops float noise (22.000000000000004) adding a whole minute.
    return max(1, math.ceil(round(minutes, 6)))


@dataclass
class Rejection:
    charger: Charger
    reason: str


@dataclass
class WalkInResult:
    session: ChargingSession | None = None
    charger: Charger | None = None
    predicted_minutes: int | None = None
    rejected: list[Rejection] = field(default_factory=list)


def rejection_reason(db: Session, charger: Charger, predicted_end: datetime) -> str | None:
    """Why a walk-in ending at `predicted_end` cannot start now on this charger."""
    if charger.status == ChargerStatus.FAULTY:
        return "charger is faulty"
    if charger.status == ChargerStatus.OFFLINE:
        return "charger is offline"
    if availability.open_session(db, charger.id) is not None:
        return "charger is in use"
    if charger.bay_occupied_since is not None:
        return "vehicle still occupies the bay; wait for confirmed release"
    now = clock.now()
    upcoming = availability.next_reservation(db, charger.id, now)
    if upcoming is None:
        return None
    start = upcoming.slot.lower
    if start <= now:
        return "charger is reserved right now"
    if predicted_end + rules.walkin_buffer > start:
        return (
            f"would finish at {clock.local(predicted_end):%H:%M}, less than "
            f"{rules.walkin_buffer_minutes} minutes before the "
            f"{clock.local(start):%H:%M} reservation"
        )
    return None


def start_on_charger(
    db: Session, charger_id: int, energy_kwh: float
) -> tuple[ChargingSession | None, str | None]:
    """Start a walk-in on one specific charger, or explain why not."""
    if not 0 < energy_kwh <= 200:
        return None, "energy must be above zero and at most 200 kWh"
    savepoint = db.begin_nested()
    charger = availability.lock_charger(db, charger_id)
    end = clock.now() + timedelta(minutes=predicted_minutes(energy_kwh, charger.power_kw))
    reason = rejection_reason(db, charger, end)
    if reason is not None:
        savepoint.rollback()
        return None, reason
    session = sessions.start(db, charger, expected_end=end, energy_requested_kwh=energy_kwh)
    savepoint.commit()
    return session, None


def start_at_station(
    db: Session, station: Station, connector: Connector, energy_kwh: float
) -> WalkInResult:
    """Uses the most powerful charger that qualifies; reports why each other one did not."""
    result = WalkInResult()
    for charger in sorted(station.chargers, key=lambda c: (-c.power_kw, c.code)):
        if charger.connector != connector:
            result.rejected.append(Rejection(charger, "incompatible connector"))
            continue
        minutes = predicted_minutes(energy_kwh, charger.power_kw)
        if result.session is not None:
            # Already placed: only report chargers that would have been refused.
            reason = rejection_reason(db, charger, clock.now() + timedelta(minutes=minutes))
        else:
            session, reason = start_on_charger(db, charger.id, energy_kwh)
            if session is not None:
                result.session, result.charger = session, charger
                result.predicted_minutes = minutes
                events.queue_remote_start(db, charger.ocpp_id, sessions.id_tag(session))
        if reason is not None:
            result.rejected.append(Rejection(charger, reason))
    return result
