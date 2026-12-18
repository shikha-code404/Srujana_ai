"""Charging sessions: start, meter, close and bill."""

from datetime import datetime, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import clock
from app.models import Charger, ChargingSession, Reservation
from app.models.enums import ReservationStatus
from app.services import availability, events, status
from app.services.payments.base import PaymentProvider


def id_tag(session: ChargingSession) -> str:
    """OCPP idTag (max 20 chars) for a session the backend started."""
    if session.energy_requested_kwh is None:
        return f"S{session.id}"
    return f"S{session.id}-K{session.energy_requested_kwh:g}"[:20]


def start(
    db: Session,
    charger: Charger,
    *,
    expected_end: datetime,
    reservation: Reservation | None = None,
    energy_requested_kwh: float | None = None,
) -> ChargingSession:
    charger.bay_occupied_since = clock.now()
    plan = reservation.charging_plan if reservation else {}
    session = ChargingSession(
        charger_id=charger.id,
        reservation_id=reservation.id if reservation else None,
        user_id=reservation.user_id if reservation else None,
        started_at=clock.now(),
        expected_end_at=expected_end,
        energy_requested_kwh=energy_requested_kwh,
        is_walk_in=reservation is None,
        price_per_kwh=plan.get("price_per_kwh", charger.price_per_kwh),
        effective_power_kw=plan.get("effective_power_kw") or charger.power_kw,
    )
    db.add(session)
    db.flush()
    status.refresh(db, charger)
    _announce(db, charger, session, "started")
    return session


def set_energy(charger: Charger, session: ChargingSession, energy_kwh: float) -> None:
    session.energy_kwh = round(max(energy_kwh, 0.0), 3)
    revenue = Decimal(str(session.energy_kwh)) * (
        session.price_per_kwh if session.price_per_kwh is not None else charger.price_per_kwh
    )
    session.revenue = revenue.quantize(Decimal("0.01"))


def reconcile_final_meter(db: Session, charger: Charger, session: ChargingSession, energy: float):
    """Update a provisional bill when the charger reports its final reading."""
    set_energy(charger, session, energy)
    if session.reservation_id:
        reservation = db.get(Reservation, session.reservation_id)
        if reservation.status == ReservationStatus.COMPLETED:
            PaymentProvider.settle_mock(db, reservation, session.revenue)
    _announce(db, charger, session, "ended")


def estimated_energy(charger: Charger, session: ChargingSession, ended_at: datetime) -> float:
    """Used when no meter reading ever arrived."""
    hours = max(ended_at - session.started_at, timedelta()) / timedelta(hours=1)
    energy = (session.effective_power_kw or charger.power_kw) * hours
    if session.energy_requested_kwh is not None:
        energy = min(energy, session.energy_requested_kwh)
    return energy


def close(
    db: Session,
    session: ChargingSession,
    ended_at: datetime,
    energy_kwh: float | None = None,
) -> None:
    charger = availability.lock_charger(db, session.charger_id)
    if session.ended_at is not None:
        return
    ended_at = max(ended_at, session.started_at)
    if energy_kwh is None:
        energy_kwh = session.energy_kwh or estimated_energy(charger, session, ended_at)
    set_energy(charger, session, energy_kwh)
    session.ended_at = ended_at
    if session.reservation_id is not None:
        reservation = db.get(Reservation, session.reservation_id)
        if reservation.status == ReservationStatus.CHECKED_IN:
            reservation.status = ReservationStatus.COMPLETED
            PaymentProvider.settle_mock(db, reservation, session.revenue)
            events.queue_event(
                db,
                "reservation",
                charger.station_id,
                reservation_id=reservation.id,
                charger_id=charger.id,
                status=reservation.status.value,
            )
    status.refresh(db, charger)
    _announce(db, charger, session, "ended")
    events.queue_event(
        db,
        "charging_complete",
        charger.station_id,
        reservation_id=session.reservation_id,
        charger_id=charger.id,
        message="Charging complete. Please return, unplug and release the bay.",
    )


def release_bay(db: Session, charger: Charger) -> None:
    if availability.open_session(db, charger.id) is not None:
        raise ValueError(
            "Charging is still active. Stop charging before confirming the bay is clear"
        )
    charger.bay_occupied_since = None
    status.refresh(db, charger)
    events.queue_event(db, "bay_released", charger.station_id, charger_id=charger.id)


def close_overdue(db: Session) -> int:
    """Close sessions whose end time has passed."""
    overdue = db.scalars(
        select(ChargingSession).where(
            ChargingSession.ended_at.is_(None), ChargingSession.expected_end_at <= clock.now()
        )
    ).all()
    for session in overdue:
        close(db, session, session.expected_end_at)
        charger = db.get(Charger, session.charger_id)
        events.queue_remote_stop(db, charger.ocpp_id, session.id)
    return len(overdue)


def _announce(db: Session, charger: Charger, session: ChargingSession, change: str) -> None:
    events.queue_event(
        db,
        "session",
        charger.station_id,
        session_id=session.id,
        charger_id=charger.id,
        change=change,
        walk_in=session.is_walk_in,
        energy_kwh=session.energy_kwh or 0,
    )
