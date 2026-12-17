"""Rolling, zero-deposit passes for the two pilot drivers on the configured day."""

import secrets
from datetime import date, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import Range
from sqlalchemy.orm import Session

from app.core import clock
from app.core.rules import rules
from app.db.session import SessionLocal
from app.demo.showcase import DRIVERS, prepare_traffic
from app.models import Charger, Reservation, Station, User
from app.models.enums import ReservationStatus, Role
from app.services import availability, charging, events, status
from app.services.compatibility import active_vehicle, matches, snapshot


def stage_passes(db: Session) -> None:
    # prepare_traffic acquires the shared showcase transaction lock.
    prepare_traffic(db)
    now = clock.now()
    start = now.replace(second=0, microsecond=0) + timedelta(
        minutes=rules.slot_alignment_minutes - now.minute % rules.slot_alignment_minutes
    )
    for email, name, model, *_ in DRIVERS:
        driver = db.scalar(
            select(User).where(User.email == email, User.name == name, User.role == Role.DRIVER)
        )
        if not driver:
            continue
        vehicle = active_vehicle(db, driver.id)
        if not vehicle or vehicle.catalogue_id != model:
            continue
        # Respect genuine reservations, a completed check-in and a visitor's cancellation.
        existing = db.scalar(
            select(Reservation.id)
            .where(
                Reservation.user_id == driver.id,
                (Reservation.status == ReservationStatus.CHECKED_IN)
                | (
                    (Reservation.status == ReservationStatus.BOOKED)
                    & (availability.slot_start() >= now - rules.grace)
                )
                | (
                    (availability.slot_start() == start)
                    & Reservation.qr_token.startswith("exhibition-")
                ),
            )
            .limit(1)
        )
        if existing:
            continue
        # Keep the staged full stations and the usual alternatives available for the story.
        names = ("Swargate", "Wakad") if vehicle.vehicle_class == "2W" else ("Panvel", "Hinjewadi")
        bays = db.scalars(
            select(Charger)
            .join(Station)
            .where(
                Station.short_name.in_(names),
                Station.is_active,
                Charger.ocpp_id.startswith("SHOWCASE-") | Charger.ocpp_id.startswith("SAMPLE-"),
            )
            .order_by(Charger.id)
        ).all()
        for candidate in bays:
            bay = availability.lock_charger(db, candidate.id)
            if not matches(bay, vehicle) or not availability.is_free_for_slot(
                db, bay, start, start + rules.slot
            ):
                continue
            db.add(
                Reservation(
                    user_id=driver.id,
                    charger_id=bay.id,
                    slot=Range(start, start + rules.slot),
                    status=ReservationStatus.BOOKED,
                    created_at=now,
                    deposit_amount=Decimal(0),
                    qr_token="exhibition-" + secrets.token_urlsafe(24),
                    vehicle_snapshot=snapshot(vehicle),
                    charging_plan=charging.estimate(bay, vehicle),
                )
            )
            db.flush()
            status.refresh(db, bay)
            events.queue_event(db, "demo_traffic", bay.station_id)
            break


def refresh_exhibition(day: date) -> None:
    local = clock.local(clock.now())
    if local.date() == day and 9 <= local.hour < 17:
        with SessionLocal() as db:
            stage_passes(db)
            events.commit(db)
