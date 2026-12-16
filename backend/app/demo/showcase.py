"""Prepare the private Pune presentation without resetting the shared pilot database."""

import argparse
import secrets
from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import Range
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import get_settings
from app.core.rules import rules
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import Charger, DriverVehicle, Reservation, Station, User
from app.models.enums import ChargerStatus, ChargerType, Connector, ReservationStatus, Role
from app.seed.data import CORRIDOR_STATIONS, DEMO_PASSWORD
from app.services import availability, events, status
from app.services.vehicle_catalogue import catalogue

DRIVERS = (
    ("scooter@demo", "Isha · Scooter demo", "ather-450x-35-current", 100, None),
    ("car@demo", "Aditya · Car demo", "tata-nexon-45", 340, 45),
)
TRAFFIC_EMAIL = "showcase-traffic@demo.invalid"
TRAFFIC_TOKEN_PREFIX = "showcase-traffic-"
# Station, bay, simulated power and tariff, connector, supported brand, initial state.
BAYS = (
    ("Deccan Gymkhana", "SHOW-2W-A", 2.5, 15, Connector.LECCS, "Ather", ChargerStatus.AVAILABLE),
    ("Kothrud", "SHOW-2W-A", 3.0, 17, Connector.LECCS, "Ather", ChargerStatus.AVAILABLE),
    ("Kothrud", "SHOW-2W-V", 3.0, 17, Connector.LECCS, "Hero VIDA", ChargerStatus.AVAILABLE),
    ("Swargate", "SHOW-2W-A", 2.0, 13, Connector.LECCS, "Ather", ChargerStatus.AVAILABLE),
    ("Aundh", "SHOW-2W-A", 3.0, 18, Connector.LECCS, "Ather", ChargerStatus.FAULTY),
    ("Wakad", "SHOW-2W-A", 3.0, 16, Connector.LECCS, "Ather", ChargerStatus.AVAILABLE),
    ("Viman Nagar", "SHOW-2W-A", 2.5, 16, Connector.LECCS, "Ather", ChargerStatus.AVAILABLE),
    ("Kharadi", "SHOW-2W-A", 3.0, 18, Connector.LECCS, "Ather", ChargerStatus.OFFLINE),
)


def seed_inventory(db: Session) -> None:
    """Add fixture accounts and bays once. Existing bookings and vehicle edits survive reruns."""
    # A local rehearsal and a hosted setup can use the same DB. Serialize provisioning.
    db.execute(text("SELECT pg_advisory_xact_lock(46420381)"))
    entries = {entry.id: entry for entry in catalogue().vehicles}
    for email, name, entry_id, range_km, dc_limit in DRIVERS:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            user = User(
                email=email, name=name, role=Role.DRIVER, password_hash=hash_password(DEMO_PASSWORD)
            )
            db.add(user)
            db.flush()
        elif user.role != Role.DRIVER or user.name != name:
            raise ValueError(f"Unexpected account at {email}; check the pilot database")
        if (
            db.scalar(
                select(DriverVehicle.id).where(
                    DriverVehicle.user_id == user.id, DriverVehicle.active
                )
            )
            is None
        ):
            entry = entries[entry_id]
            db.add(
                DriverVehicle(
                    user_id=user.id,
                    catalogue_id=entry_id,
                    vehicle_class=entry.vehicle_class,
                    brand=entry.brand,
                    model=entry.model,
                    variant=entry.variant,
                    model_year=2026 if entry.vehicle_class == "2W" else 2025,
                    connectors=[connector.value for connector in entry.connectors],
                    full_range_km=range_km,
                    battery_kwh=entry.battery_kwh,
                    max_ac_kw=entry.max_ac_kw,
                    max_dc_kw=dc_limit,
                )
            )
    for area, code, power, tariff, connector, brand, condition in BAYS:
        station = db.scalars(
            select(Station).where(Station.short_name == area, Station.is_active)
        ).one()
        ocpp_id = f"SHOWCASE-{station.id}-{code}"
        if db.scalar(select(Charger.id).where(Charger.ocpp_id == ocpp_id)) is not None:
            continue
        bay = Charger(
            station_id=station.id,
            code=code,
            ocpp_id=ocpp_id,
            charger_type=ChargerType.DC,
            connector=connector,
            power_kw=power,
            price_per_kwh=Decimal(tariff),
            supported_brands=[brand],
            supported_models=["450X"] if area == "Deccan Gymkhana" else [],
            access_notes="Simulated Pune showcase bay. Brand access and tariff are sample data.",
            status=condition,
        )
        db.add(bay)
    db.flush()


def prepare_traffic(
    db: Session, *, car_only: bool = False, slot_start: datetime | None = None
) -> tuple[object, list[str]]:
    """Reserve the next presentation window with normal database overlap protection."""
    db.execute(text("SELECT pg_advisory_xact_lock(46420381)"))
    traffic = db.scalar(select(User).where(User.email == TRAFFIC_EMAIL))
    if traffic is None:
        traffic = User(
            email=TRAFFIC_EMAIL,
            name="Simulated advance booking",
            role=Role.DRIVER,
            password_hash=hash_password(secrets.token_urlsafe(32)),
        )
        db.add(traffic)
        db.flush()
    elif traffic.role != Role.DRIVER or traffic.name != "Simulated advance booking":
        raise ValueError("The synthetic traffic account has unexpected details")

    now = clock.now()
    start = now + timedelta(minutes=rules.min_lead_minutes + 1)
    start = start.replace(second=0, microsecond=0)
    start += timedelta(minutes=(-start.minute) % rules.slot_alignment_minutes)
    if start - now < timedelta(minutes=rules.min_lead_minutes + 1):
        start += timedelta(minutes=rules.slot_alignment_minutes)
    if slot_start is not None:
        if slot_start.tzinfo is None or slot_start.utcoffset() is None:
            raise ValueError("The presentation slot needs an explicit timezone")
        start = slot_start.astimezone(UTC)
        if (
            start <= now
            or start.second
            or start.microsecond
            or start.minute % rules.slot_alignment_minutes
        ):
            raise ValueError("Choose a future presentation slot aligned to a quarter hour")
    end = start + timedelta(minutes=90)
    lonavala = next(spec for spec in CORRIDOR_STATIONS if spec["short_name"] == "Lonavala")
    expected = [f"SAMPLE-{lonavala['key']}-{code}" for code in ("L1", "L2")]
    target_bays = Charger.ocpp_id.in_(expected)
    if not car_only:
        target_bays |= (
            (Station.short_name == "Deccan Gymkhana")
            & (Charger.code == "SHOW-2W-A")
            & Charger.ocpp_id.startswith("SHOWCASE-")
        )
    bays = db.execute(
        select(Charger.id, Station.short_name).join(Station).where(target_bays).order_by(Charger.id)
    ).all()
    if len(bays) != (2 if car_only else 3):
        raise ValueError("Expected sample showcase bays were not found")
    notes = []
    for bay_id, area in bays:
        bay = availability.lock_charger(db, bay_id)
        old = db.scalars(
            select(Reservation).where(
                Reservation.charger_id == bay_id,
                Reservation.user_id == traffic.id,
                Reservation.qr_token.startswith(TRAFFIC_TOKEN_PREFIX),
                Reservation.status == ReservationStatus.BOOKED,
            )
        ).all()
        if any(
            res.slot.lower <= start
            and res.slot.upper >= start + rules.slot
            and res.slot.lower + rules.grace >= now
            for res in old
        ):
            notes.append(f"{area} {bay.code}: sample booking already covers the first slot")
            continue
        for res in old:
            res.status = ReservationStatus.CANCELLED
        db.flush()
        if not availability.is_free_for_slot(db, bay, start, end):
            notes.append(f"{area} {bay.code}: existing activity or hardware state retained")
            continue
        db.add(
            Reservation(
                charger_id=bay_id,
                user_id=traffic.id,
                slot=Range(start, end),
                status=ReservationStatus.BOOKED,
                deposit_amount=Decimal(0),
                qr_token=TRAFFIC_TOKEN_PREFIX + secrets.token_urlsafe(16),
            )
        )
        status.refresh(db, bay)
        events.queue_event(db, "demo_traffic", bay.station_id)
        notes.append(f"{area} {bay.code}: sample booking added")
    return start, notes


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    traffic_mode = parser.add_mutually_exclusive_group()
    traffic_mode.add_argument("--traffic", action="store_true", help="Stage both demo stations")
    traffic_mode.add_argument("--car-only", action="store_true", help="Stage only Lonavala")
    parser.add_argument("--start", type=datetime.fromisoformat, help="Busy slot with timezone")
    args = parser.parse_args()
    if args.start and not (args.traffic or args.car_only):
        parser.error("--start requires --traffic or --car-only")
    settings = get_settings()
    if settings.ENV.lower() not in {"dev", "pilot"}:
        raise SystemExit("Showcase fixtures require a development or pilot database")
    with SessionLocal() as db:
        seed_inventory(db)
        if args.traffic or args.car_only:
            start, notes = prepare_traffic(db, car_only=args.car_only, slot_start=args.start)
        events.commit(db)
    print("Showcase scooter and car accounts and Pune sample inventory ready.")
    if args.traffic or args.car_only:
        print(f"First busy slot at {clock.local(start):%d %b %H:%M} IST")
        for note in notes:
            print(note)


if __name__ == "__main__":
    main()
