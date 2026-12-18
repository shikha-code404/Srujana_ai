"""Walk-ins and early use: charge now only if it ends well before the next booking."""

import math
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.core import clock
from app.core.rules import rules
from app.models import Charger, ChargingSession, Station
from app.models.enums import ChargerStatus, Connector
from app.services import availability, compatibility, events, sessions
from app.services.vehicle_catalogue import catalogue


def find_model(vehicle_id):
    if vehicle_id is None:
        return None
    model = next((v for v in catalogue().vehicles if v.id == vehicle_id), None)
    if not model:
        raise ValueError("Choose a model from the vehicle search")
    return model


def arrival_details(body, station):
    vehicle = find_model(body.vehicle_id)
    bays = [c for c in station.chargers if c.connector == body.connector]
    if not bays or (vehicle and not any(compatibility.matches(c, vehicle) for c in bays)):
        raise ValueError("No compatible bay at this station for that model and connector")
    fields = body.model_dump()
    if vehicle:
        fields["vehicle_model"] = f"{vehicle.brand} {vehicle.model}"
        if vehicle.battery_kwh:
            fields["vehicle_model"] += f" ? {vehicle.battery_kwh:g} kWh"
        if body.target_soc is not None:
            if not vehicle.battery_kwh:
                raise ValueError("Battery size unavailable. Choose duration.")
            fields["energy_kwh"] = round(
                vehicle.battery_kwh * (body.target_soc - body.current_soc) / 100, 3
            )
    return fields


def pilot_rate(charger, vehicle):
    # Pilot simulator runs at bay power. Respect lower published AC limits when known.
    if vehicle and charger.charger_type == "AC" and vehicle.max_ac_kw:
        return min(charger.power_kw, vehicle.max_ac_kw)
    return charger.power_kw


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
    db: Session, charger_id: int, energy_kwh: float | None, *, duration=None, vehicle=None
) -> tuple[ChargingSession | None, str | None]:
    """Start a walk-in on one specific charger, or explain why not."""
    if duration is None and (energy_kwh is None or not 0 < energy_kwh <= 200):
        return None, "energy must be above zero and at most 200 kWh"
    savepoint = db.begin_nested()
    charger = availability.lock_charger(db, charger_id)
    rate = pilot_rate(charger, vehicle)
    end = clock.now() + timedelta(minutes=duration or predicted_minutes(energy_kwh, rate))
    reason = rejection_reason(db, charger, end)
    if reason is not None:
        savepoint.rollback()
        return None, reason
    if duration:
        energy_kwh = round(rate * duration / 60, 3)
        if vehicle and vehicle.battery_kwh:
            energy_kwh = min(energy_kwh, vehicle.battery_kwh)
    session = sessions.start(db, charger, expected_end=end, energy_requested_kwh=energy_kwh)
    session.effective_power_kw = rate
    savepoint.commit()
    return session, None


def start_at_station(
    db: Session,
    station: Station,
    connector: Connector,
    energy_kwh: float | None,
    *,
    duration=None,
    vehicle=None,
) -> WalkInResult:
    """Uses the most powerful charger that qualifies; reports why each other one did not."""
    result = WalkInResult()
    for charger in sorted(station.chargers, key=lambda c: (-c.power_kw, c.code)):
        if charger.connector != connector or (
            vehicle and not compatibility.matches(charger, vehicle)
        ):
            result.rejected.append(Rejection(charger, "incompatible connector"))
            continue
        minutes = duration or predicted_minutes(energy_kwh, pilot_rate(charger, vehicle))
        if result.session is not None:
            # Already placed: only report chargers that would have been refused.
            reason = rejection_reason(db, charger, clock.now() + timedelta(minutes=minutes))
        else:
            session, reason = start_on_charger(
                db, charger.id, energy_kwh, duration=duration, vehicle=vehicle
            )
            if session is not None:
                result.session, result.charger = session, charger
                result.predicted_minutes = minutes
                events.queue_remote_start(db, charger.ocpp_id, sessions.id_tag(session))
        if reason is not None:
            result.rejected.append(Rejection(charger, reason))
    return result
