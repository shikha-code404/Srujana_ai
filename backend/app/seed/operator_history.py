"""Opt-in, past-only traffic for Meera's two Lonavala demonstration bays."""

from datetime import timedelta
from decimal import Decimal
from random import Random
from secrets import token_urlsafe

from sqlalchemy import insert, or_, select, text
from sqlalchemy.dialects.postgresql import Range

from app.core import clock
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import ChargingSession, Reservation, UnmetRequest, User
from app.models.enums import Role, UnmetReason
from app.repositories.operators import stations_for

EMAIL = "lonavala-history@evconnect.invalid"


def populate(db, now):
    db.execute(text("SELECT pg_advisory_xact_lock(70629189)"))
    meera = db.scalar(select(User).where(User.email == "meera@demo", User.role == Role.OPERATOR))
    sites = stations_for(db, meera.id) if meera else []
    site = next((s for s in sites if s.name == "Lonavala food plaza"), None)
    if not site or {c.ocpp_id for c in site.chargers} != {"SAMPLE-LON-L1", "SAMPLE-LON-L2"}:
        raise ValueError("Expected Meera's two sample Lonavala chargers")
    actor = db.scalar(select(User).where(User.email == EMAIL))
    if not actor:
        actor = User(
            name="Simulated Lonavala traffic",
            email=EMAIL,
            role=Role.DRIVER,
            password_hash=hash_password(token_urlsafe(24)),
        )
        db.add(actor)
        db.flush()
    start = clock.local(now).replace(hour=0, minute=0, second=0, microsecond=0) - timedelta(days=13)
    cutoff = now - timedelta(minutes=15)
    bays = sorted(site.chargers, key=lambda c: c.code)
    sessions = []
    misses = []
    overlap = {}
    for bay in bays:
        slots = list(
            db.scalars(
                select(Reservation.slot).where(
                    Reservation.charger_id == bay.id, Reservation.slot.overlaps(Range(start, now))
                )
            )
        )
        for a, b, uid in db.execute(
            select(
                ChargingSession.started_at, ChargingSession.ended_at, ChargingSession.user_id
            ).where(
                ChargingSession.charger_id == bay.id,
                ChargingSession.started_at < now,
                or_(ChargingSession.ended_at.is_(None), ChargingSession.ended_at > start),
            )
        ):
            slots.append(Range(a, b or now))
            if uid == actor.id and b:
                overlap.setdefault(clock.local(a).replace(minute=0), []).append((a, b))
        for offset in range(14):
            day = start + timedelta(days=offset)
            for h in range(6, 23):
                hour = day + timedelta(hours=h)
                rng = Random(f"{bay.ocpp_id}-{hour.isoformat()}")
                chance = {
                    8: 0.71,
                    9: 0.81,
                    10: 0.68,
                    13: 0.59,
                    17: 0.74,
                    18: 0.94,
                    19: 0.81,
                    20: 0.59,
                }.get(h, 0.33)
                if rng.random() > chance + 0.11 * (day.weekday() >= 5) - 0.13 * (bay.code == "L2"):
                    continue
                a = hour + timedelta(minutes=rng.randint(0, 14))
                minutes = rng.randint(24, 44)
                b = a + timedelta(minutes=minutes)
                if b > cutoff or any(s.overlaps(Range(a, b)) for s in slots):
                    continue
                power_kw = round(bay.power_kw * rng.uniform(0.48, 0.83), 2)
                energy = round(power_kw * minutes / 60, 2)
                sessions.append(
                    dict(
                        charger_id=bay.id,
                        user_id=actor.id,
                        is_walk_in=True,
                        started_at=a,
                        ended_at=b,
                        effective_power_kw=power_kw,
                        energy_kwh=energy,
                        price_per_kwh=bay.price_per_kwh,
                        revenue=Decimal(str(energy)) * bay.price_per_kwh,
                    )
                )
                overlap.setdefault(hour, []).append((a, b))
    existing = set(
        db.scalars(
            select(UnmetRequest.created_at).where(
                UnmetRequest.station_id == site.id,
                UnmetRequest.user_id == actor.id,
                UnmetRequest.created_at >= start,
            )
        )
    )
    for hour, spans in overlap.items():
        if len(spans) != 2 or Random(hour.isoformat()).random() > 0.37:
            continue
        when = max(a for a, b in spans) + timedelta(minutes=2)
        if when in existing or when + timedelta(minutes=5) >= min(b for a, b in spans):
            continue
        misses.append(
            dict(
                station_id=site.id,
                user_id=actor.id,
                created_at=when,
                requested_slot=Range(when + timedelta(minutes=5), when + timedelta(minutes=35)),
                connector=bays[0].connector,
                reason=UnmetReason.ALL_FULL,
            )
        )
    for model, rows in [(ChargingSession, sessions), (UnmetRequest, misses)]:
        if rows:
            db.execute(insert(model.__table__).inline(), rows)
    return len(sessions), len(misses)


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()
    with SessionLocal() as db:
        counts = populate(db, clock.now())
        if args.apply:
            db.commit()
        print("Applied" if args.apply else "Preview", "sessions and unmet requests:", counts)
