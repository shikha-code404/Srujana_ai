"""Optional booking and charging history for the fictional pilot sites."""

from collections import Counter
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from random import Random
from secrets import token_urlsafe

from sqlalchemy import exists, or_, select, update
from sqlalchemy.dialects.postgresql import Range
from sqlalchemy.orm import Session

from app.core import clock
from app.core.security import hash_password
from app.models import Charger, ChargingSession, Reservation, UnmetRequest, User
from app.models.enums import ReservationStatus, Role, UnmetReason
from app.seed import data

DEFAULT_START = date(2026, 12, 6)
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
                    if day != DEFAULT_END or begins.time() < time(12):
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
        for spec in data.CORRIDOR_STATIONS + data.PILOT_CORRIDOR_STATIONS
        for code, *_ in spec["chargers"]
    }
    station_bays = corridor_ids | {
        f"SAMPLE-{spec['key']}-{code}"
        for spec in data.CITY_STATIONS + data.PILOT_CITY_STATIONS
        for code, *_ in spec["chargers"]
    }
    counts = {"timetable_bookings": 0, "timetable_sessions": 0, "timetable_unmet": 0}
    chargers = db.scalars(
        select(Charger)
        .where(Charger.ocpp_id.in_(station_bays))
        .order_by(Charger.id)
        .with_for_update()
    ).all()
    if end == DEFAULT_END:
        noon = datetime.combine(end, time(12), clock.IST)
        # Retire only future, unstarted slots from the earlier timetable fixture.
        db.execute(
            update(Reservation)
            .where(
                Reservation.charger_id.in_([bay.id for bay in chargers]),
                Reservation.user_id == traffic.id,
                Reservation.status == ReservationStatus.BOOKED,
                Reservation.slot.overlaps(Range(noon, end_at)),
                ~exists().where(ChargingSession.reservation_id == Reservation.id),
            )
            .values(status=ReservationStatus.CANCELLED)
        )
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
            rng = Random(f"{charger.ocpp_id}:{booking.slot.lower.isoformat()}")
            delay = rng.choices([0, 2, 5, 8], [35, 40, 20, 5])[0]
            arrival = booking.slot.lower + timedelta(minutes=delay)
            duration = rng.randint(12, 27 - delay)
            power = charger.power_kw * rng.uniform(0.42, 0.93)
            energy = round(power * duration / 60, 2)
            db.add(
                ChargingSession(
                    charger_id=charger.id,
                    reservation_id=booking.id,
                    user_id=traffic.id,
                    started_at=arrival,
                    ended_at=arrival + timedelta(minutes=duration),
                    energy_kwh=energy,
                    revenue=Decimal(str(energy)) * charger.price_per_kwh,
                    is_walk_in=False,
                    price_per_kwh=charger.price_per_kwh,
                    effective_power_kw=power,
                )
            )
        counts["timetable_sessions"] += len(completed)
    counts["timetable_unmet"] = seed_unmet(db, chargers, traffic.id, start_at, end_at, now)
    return counts


def seed_unmet(
    db: Session,
    chargers: list[Charger],
    traffic_id: int,
    start: datetime,
    end: datetime,
    now: datetime,
) -> int:
    """Generate repeatable demand only when every bay for that connector was booked."""
    pool = []
    for number in range(1, 5):
        email = f"december-demand-{number}@evconnect.invalid"
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(
                email=email,
                name=f"Pilot driver {number}",
                role=Role.DRIVER,
                password_hash=hash_password(token_urlsafe(24)),
            )
            db.add(user)
        pool.append(user)
    db.flush()
    bays = {bay.id: (bay.station_id, bay.connector) for bay in chargers}
    capacity = Counter(bays.values())
    occupied = Counter(
        (*bays[charger_id], slot.lower)
        for charger_id, slot in db.execute(
            select(Reservation.charger_id, Reservation.slot).where(
                Reservation.charger_id.in_(bays),
                Reservation.user_id == traffic_id,
                Reservation.status.in_(
                    [
                        ReservationStatus.BOOKED,
                        ReservationStatus.CHECKED_IN,
                        ReservationStatus.COMPLETED,
                        ReservationStatus.EXPIRED,
                    ]
                ),
                Reservation.slot.overlaps(Range(start, end)),
            )
        )
        if start <= slot.lower < min(end, now)
        and (
            clock.local(slot.lower).date() != DEFAULT_END
            or clock.local(slot.lower).time() < time(12)
        )
    )
    existing = {
        (station, connector, user, slot.lower)
        for station, connector, user, slot in db.execute(
            select(
                UnmetRequest.station_id,
                UnmetRequest.connector,
                UnmetRequest.user_id,
                UnmetRequest.requested_slot,
            ).where(UnmetRequest.user_id.in_([u.id for u in pool]))
        )
    }
    count = 0
    for (station, connector, begins), used in occupied.items():
        rng = Random(f"{station}:{connector}:{begins.isoformat()}")
        if used < capacity[station, connector] or rng.random() > 0.30:
            continue
        for user in rng.sample(pool, rng.choices([1, 2, 3], [70, 25, 5])[0]):
            if (station, connector, user.id, begins) in existing:
                continue
            db.add(
                UnmetRequest(
                    station_id=station,
                    connector=connector,
                    user_id=user.id,
                    requested_slot=Range(begins, begins + SLOT),
                    reason=UnmetReason.ALL_FULL,
                    created_at=begins - timedelta(minutes=rng.choice([30, 45, 60, 90])),
                )
            )
            count += 1
    return count
