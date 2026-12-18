"""Charger failure and repair."""

import logging
from dataclasses import dataclass, field

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import clock
from app.models import Charger, Reservation, Station
from app.models.enums import ChargerStatus, ReservationStatus, UnmetReason
from app.services import availability, booking, events, sessions, status
from app.services.charging import estimate
from app.services.compatibility import booked_vehicle, matches
from app.services.payments import get_provider

log = logging.getLogger(__name__)


@dataclass
class FaultResult:
    moved: list[Reservation] = field(default_factory=list)
    cancelled: list[Reservation] = field(default_factory=list)


def report_fault(db: Session, charger_id: int) -> FaultResult:
    result = FaultResult()
    charger = availability.lock_charger(db, charger_id)
    if charger.status == ChargerStatus.FAULTY:
        return result
    status.set_status(db, charger, ChargerStatus.FAULTY)

    session = availability.open_session(db, charger.id)
    if session is not None:
        session.failure_reason = "Charger fault"
        # Bill what was delivered up to the failure.
        sessions.close(db, session, clock.now())
        events.queue_remote_stop(db, charger.ocpp_id, session.id)

    future = db.scalars(
        select(Reservation)
        .where(
            Reservation.charger_id == charger.id,
            Reservation.status == ReservationStatus.BOOKED,
            availability.slot_end() > clock.now(),
        )
        .order_by(availability.slot_start())
        .with_for_update()
    ).all()
    for reservation in future:
        if _move(db, charger, reservation):
            result.moved.append(reservation)
        else:
            _cancel(db, charger, reservation)
            result.cancelled.append(reservation)
    return result


def repair(db: Session, charger_id: int) -> None:
    charger = availability.lock_charger(db, charger_id)
    if charger.status == ChargerStatus.FAULTY:
        status.restore(db, charger)


def _move(db: Session, broken: Charger, reservation: Reservation) -> bool:
    candidates = db.scalars(
        select(Charger.id)
        .where(
            Charger.station_id == broken.station_id,
            Charger.connector == broken.connector,
            Charger.id != broken.id,
        )
        .order_by(Charger.power_kw.desc(), Charger.code)
    ).all()
    for candidate_id in candidates:
        savepoint = db.begin_nested()
        try:
            candidate = availability.lock_charger(db, candidate_id)
            slot = reservation.slot
            vehicle = booked_vehicle(reservation)
            if not matches(candidate, vehicle):
                savepoint.rollback()
                continue
            plan = reservation.charging_plan
            if plan and plan.get("energy_kwh") is not None:
                try:
                    replacement = estimate(candidate, vehicle, energy_kwh=plan["energy_kwh"])
                except ValueError:
                    savepoint.rollback()
                    continue
                if replacement["reserved_minutes"] > (slot.upper - slot.lower).total_seconds() / 60:
                    savepoint.rollback()
                    continue
                # Honour the booked tariff even when the spare's current tariff differs.
                reservation.charging_plan = {
                    **plan,
                    "effective_power_kw": replacement["effective_power_kw"],
                    "charging_minutes": replacement["charging_minutes"],
                }
            if not availability.is_free_for_slot(db, candidate, slot.lower, slot.upper):
                savepoint.rollback()
                continue
            reservation.charger_id = candidate.id
            db.flush()
        except IntegrityError:
            savepoint.rollback()
            continue
        savepoint.commit()
        status.refresh(db, candidate)
        booking.announce(db, candidate, reservation, moved_from_charger_id=broken.id)
        log.info(
            "reservation %s moved from charger %s to %s", reservation.id, broken.id, candidate.id
        )
        return True
    return False


def _cancel(db: Session, broken: Charger, reservation: Reservation) -> None:
    reservation.status = ReservationStatus.CANCELLED
    db.flush()
    get_provider().refund(db, reservation)
    booking.announce(db, broken, reservation, cancelled_reason="charger_faulty")
    station = db.get(Station, broken.station_id)
    slot = reservation.slot
    alternative = booking.find_alternative(
        db,
        station,
        broken.connector,
        slot.lower,
        slot.upper,
        booked_vehicle(reservation),
        target={"energy_kwh": reservation.charging_plan["energy_kwh"]}
        if reservation.charging_plan.get("energy_kwh") is not None
        else None,
    )
    booking.record_unmet(
        db,
        station,
        reservation.user_id,
        broken.connector,
        slot,
        UnmetReason.CHARGER_FAULTY,
        alternative,
    )
    log.warning(
        "reservation %s cancelled and refunded: no spare charger for faulty charger %s",
        reservation.id,
        broken.id,
    )
