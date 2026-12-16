"""Optional booking and charging history for the fictional pilot sites."""

from datetime import date, datetime, time, timedelta
from decimal import Decimal
from random import Random
from secrets import token_urlsafe

from sqlalchemy import or_, select
from sqlalchemy.dialects.postgresql import Range
from sqlalchemy.orm import Session

from app.core import clock
from app.core.security import hash_password
from app.models import Charger, ChargingSession, Reservation, User
from app.models.enums import ReservationStatus, Role
from app.seed import data

DEFAULT_START = date(2026, 12, 1)
DEFAULT_END = date(2026, 12, 19)
TRAFFIC_EMAIL = "december-traffic@evconnect.invalid"
SLOT = timedelta(minutes=30)


def timetable(start: date, end: date, charger_key: str, corridor: bool):
    """Yield non-overlapping slots in IST with more demand at each site's peak times."""
    rng = Random(charger_key)
    day = start
    while day <= end:
        weekend = day.weekday() >= 5
        for hour in range(7, 23):
            if corridor:
                peak = (weekend and (8 <= hour < 12 or 16 <= hour < 21)) or (
                    not weekend and hour in (8, 9, 18, 19)
                )
            else:
                peak = not weekend and (8 <= hour < 11 or 17 <= hour < 21)
            for minute in (0, 30):
                if rng.random() < (0.78 if peak else 0.13):
                    begins = datetime.combine(day, time(hour, minute), clock.IST)
                    yield begins, begins + SLOT
        day += timedelta(days=1)


def seed_timetable(db: Session, start: date, end: date) -> dict[str, int]:
    now = clock.now()
    start_at = datetime.combine(start, time.min, clock.IST)
    end_at = datetime.combine(end + timedelta(days=1), time.min, clock.IST)
    window = Range(start_at, end_at)
    traffic = db.scalar(select(User).where(User.email == TRAFFIC_EMAIL))
    if traffic is None:
        traffic = User(
            name="Simulated charging traffic",
            email=TRAFFIC_EMAIL,
            role=Role.DRIVER,
            password_hash=hash_password(token_urlsafe(24)),
        )
        db.add(traffic)
        db.flush()

    corridor_ids = {
        f"SAMPLE-{spec['key']}-{code}"
        for spec in data.PILOT_CORRIDOR_STATIONS
        for code, *_ in spec["chargers"]
    }
    station_bays = corridor_ids | {
        f"SAMPLE-{spec['key']}-{code}"
        for spec in data.PILOT_CITY_STATIONS
        for code, *_ in spec["chargers"]
    }
    counts = {"timetable_bookings": 0, "timetable_sessions": 0}
    chargers = db.scalars(
        select(Charger)
        .where(Charger.ocpp_id.in_(station_bays))
        .order_by(Charger.id)
        .with_for_update()
    ).all()
    for charger in chargers:
        occupied = list(
            db.scalars(
                select(Reservation.slot).where(
                    Reservation.charger_id == charger.id, Reservation.slot.overlaps(window)
                )
            )
        )
        sessions = db.execute(
            select(ChargingSession.started_at, ChargingSession.ended_at).where(
                ChargingSession.charger_id == charger.id,
                ChargingSession.started_at < end_at,
                or_(ChargingSession.ended_at.is_(None), ChargingSession.ended_at > start_at),
            )
        )
        occupied.extend(Range(begins, ends or end_at) for begins, ends in sessions)
        completed = []
        for begins, ends in timetable(start, end, charger.ocpp_id, charger.ocpp_id in corridor_ids):
            if begins <= now < ends or any(slot.overlaps(Range(begins, ends)) for slot in occupied):
                continue
            historical = ends <= now
            booking = Reservation(
                charger_id=charger.id,
                user_id=traffic.id,
                slot=Range(begins, ends),
                status=ReservationStatus.COMPLETED if historical else ReservationStatus.BOOKED,
                deposit_amount=Decimal(0),
                qr_token=token_urlsafe(24),
                created_at=min(now, begins - timedelta(minutes=90)),
                charging_plan={"price_per_kwh": float(charger.price_per_kwh)},
            )
            db.add(booking)
            counts["timetable_bookings"] += 1
            if historical:
                completed.append(booking)
        db.flush()
        for booking in completed:
            # Vary start delay and leave turnover time before the next booking.
            delay = (booking.slot.lower.day + charger.id + booking.slot.lower.hour) % 6
            arrival = booking.slot.lower + timedelta(minutes=delay)
            power = charger.power_kw * 0.7
            energy = round(power * (25 - delay) / 60, 2)
            db.add(
                ChargingSession(
                    charger_id=charger.id,
                    reservation_id=booking.id,
                    user_id=traffic.id,
                    started_at=arrival,
                    ended_at=booking.slot.lower + timedelta(minutes=25),
                    energy_kwh=energy,
                    revenue=Decimal(str(energy)) * charger.price_per_kwh,
                    is_walk_in=False,
                    price_per_kwh=charger.price_per_kwh,
                    effective_power_kw=power,
                )
            )
        counts["timetable_sessions"] += len(completed)
    return counts
