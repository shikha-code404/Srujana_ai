"""Booking engine.

Nothing here commits: the caller owns the transaction and calls `events.commit(db)`.
Locks are always taken charger first, then reservation.
"""

import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import Range
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, aliased, selectinload

from app.core import clock
from app.core.rules import rules
from app.models import Charger, Reservation, Station, UnmetRequest, User
from app.models.enums import Connector, ReservationStatus, UnmetReason
from app.services import availability, bay_codes, charging, events, sessions, status
from app.services.compatibility import active_vehicle, matches, snapshot
from app.services.payments import get_provider

_EXCLUSION_VIOLATION = "23P01"


class BookingError(Exception):
    def __init__(self, message: str, status_code: int = 409) -> None:
        super().__init__(message)
        self.status_code = status_code


@dataclass
class Alternative:
    station: Station
    charger: Charger
    distance_km: float


@dataclass
class BookingOutcome:
    reservation: Reservation | None = None
    unmet: UnmetRequest | None = None
    alternative: Alternative | None = None


def validate_slot(start: datetime, now: datetime) -> None:
    if start.minute % rules.slot_alignment_minutes or start.second or start.microsecond:
        raise BookingError(
            f"Slots start every {rules.slot_alignment_minutes} minutes on the clock", 422
        )
    lead = start - now
    if not (
        timedelta(minutes=rules.min_lead_minutes)
        <= lead
        <= timedelta(minutes=rules.max_lead_minutes)
    ):
        raise BookingError(
            f"A slot must start between {rules.min_lead_minutes} and "
            f"{rules.max_lead_minutes} minutes from now",
            422,
        )


def _by_power(chargers) -> list[Charger]:
    return sorted(chargers, key=lambda c: (-c.power_kw, c.code))


def _try_reserve(
    db: Session,
    charger_id: int,
    user_id: int,
    start: datetime,
    end: datetime,
    *,
    vehicle=None,
    plan=None,
    target=None,
) -> Reservation | None:
    """Reserve this charger, or None if it is taken (including by a concurrent request)."""
    savepoint = db.begin_nested()
    try:
        charger = availability.lock_charger(db, charger_id)
        if not matches(charger, vehicle):
            savepoint.rollback()
            return None
        if target is not None:
            # Operator edits may have committed while this request waited for the row lock.
            plan = charging.estimate(charger, vehicle, **target)
            end = start + timedelta(minutes=plan["reserved_minutes"])
        if not availability.is_free_for_slot(db, charger, start, end):
            savepoint.rollback()  # releases the row lock
            return None
        reservation = Reservation(
            charger_id=charger_id,
            user_id=user_id,
            slot=Range(start, end),
            status=ReservationStatus.BOOKED,
            deposit_amount=rules.deposit_amount,
            qr_token=secrets.token_urlsafe(24),
            created_at=clock.now(),
            vehicle_snapshot=snapshot(vehicle),
            charging_plan=plan or {},
        )
        db.add(reservation)
        db.flush()
    except IntegrityError as exc:
        savepoint.rollback()
        # The database constraint is the final word on overlaps.
        if getattr(exc.orig, "sqlstate", None) != _EXCLUSION_VIOLATION:
            raise
        return None
    except ValueError as exc:
        savepoint.rollback()
        raise BookingError(str(exc), 422) from exc
    savepoint.commit()
    return reservation


def create(
    db: Session,
    user: User,
    station_id: int,
    connector: Connector,
    slot_start: datetime,
    *,
    charger_id=None,
    alternatives_only: bool = False,
    **target,
) -> BookingOutcome:
    station = db.get(Station, station_id)
    if station is None or not station.is_active:
        raise BookingError("Station not found", 404)
    start = slot_start.astimezone(UTC)
    validate_slot(start, clock.now())
    end = start + (
        timedelta(minutes=target["duration_minutes"])
        if target.get("duration_minutes")
        else rules.slot
    )

    vehicle = active_vehicle(db, user.id)
    compatible = _by_power(
        c
        for c in station.chargers
        if c.connector == connector
        and matches(c, vehicle)
        and (charger_id is None or c.id == charger_id)
    )
    invalid = []
    plans = {}
    for candidate in compatible:
        try:
            plan = charging.estimate(candidate, vehicle, **target)
        except ValueError as error:
            invalid.append(str(error))
            continue
        plans[candidate.id] = plan
        end = start + timedelta(minutes=plan["reserved_minutes"])
        if alternatives_only:
            if availability.is_free_for_slot(db, candidate, start, end):
                return BookingOutcome()
            continue
        reservation = _try_reserve(
            db, candidate.id, user.id, start, end, vehicle=vehicle, plan=plan, target=target
        )
        if reservation is not None:
            charger = db.get(Charger, reservation.charger_id)
            get_provider().hold(db, reservation)
            status.refresh(db, charger)
            announce(db, charger, reservation)
            return BookingOutcome(reservation=reservation)

    if compatible and not plans and invalid:
        raise BookingError(invalid[0], 422)

    if not compatible:
        reason = UnmetReason.NONE_COMPATIBLE
    elif all(c.status in availability.UNUSABLE for c in compatible):
        reason = UnmetReason.CHARGER_FAULTY
    else:
        reason = UnmetReason.ALL_FULL
    alternative = find_alternative(db, station, connector, start, end, vehicle, target=target)
    unmet = record_unmet(db, station, user.id, connector, Range(start, end), reason, alternative)
    if unmet.nearby_result is None:
        unmet.nearby_result = nearby_coverage(db, station, vehicle, connector, start, target)
    if alternative and unmet.suggested_station_id != alternative.station.id:
        unmet.suggested_station_id = alternative.station.id
    return BookingOutcome(unmet=unmet, alternative=alternative)


def nearby_coverage(db, station, vehicle, connector, start, target):
    """Use the requested station as the origin. Recheck every compatible bay within 5 km."""
    origin = aliased(Station)
    centre = (
        select(func.geography(origin.location)).where(origin.id == station.id).scalar_subquery()
    )
    distance = func.ST_DWithin(func.geography(Station.location), centre, 5000)
    stations = db.scalars(
        select(Station).where(Station.is_active, distance).options(selectinload(Station.chargers))
    )
    blocked = set()
    for nearby in stations:
        for bay in nearby.chargers:
            if bay.connector != connector or not matches(bay, vehicle):
                continue
            if bay.status in availability.UNUSABLE:
                blocked.add("unavailable")
                continue
            try:
                plan = charging.estimate(bay, vehicle, **target)
            except ValueError:
                blocked.add("target restriction")
                continue
            if availability.is_free_for_slot(
                db, bay, start, start + timedelta(minutes=plan["reserved_minutes"])
            ):
                return "available"
            blocked.add("busy")
    return " + ".join(sorted(blocked)) or "incompatible"


def find_alternative(
    db: Session,
    station: Station,
    connector: Connector,
    start: datetime,
    end: datetime,
    vehicle=None,
    target=None,
) -> Alternative | None:
    """Nearest other station with a free compatible charger for the same slot.

    From a corridor station, other corridor stations come first, ordered by corridor km.
    Otherwise, and as a fallback, stations are ordered by straight-line distance.
    """
    origin = aliased(Station)  # an alias, so the subquery does not correlate with the outer query
    distance = func.ST_Distance(
        func.geography(Station.location),
        select(func.geography(origin.location)).where(origin.id == station.id).scalar_subquery(),
    )
    rows = db.execute(
        select(Station, distance).where(Station.id != station.id, Station.is_active)
    ).all()

    def ranking(row) -> tuple:
        other, metres = row
        if station.corridor_km is not None and other.corridor_km is not None:
            return (0, abs(other.corridor_km - station.corridor_km))
        return (1, metres / 1000)

    for other, metres in sorted(rows, key=ranking):
        for charger in _by_power(
            c for c in other.chargers if c.connector == connector and matches(c, vehicle)
        ):
            candidate_end = end
            if target:
                try:
                    plan = charging.estimate(charger, vehicle, **target)
                    candidate_end = start + timedelta(minutes=plan["reserved_minutes"])
                except ValueError:
                    continue
            if availability.is_free_for_slot(db, charger, start, candidate_end):
                group, km = ranking((other, metres))
                return Alternative(other, charger, round(km, 1))
    return None


def record_unmet(
    db: Session,
    station: Station,
    user_id: int,
    connector: Connector,
    slot: Range,
    reason: UnmetReason,
    alternative: Alternative | None,
) -> UnmetRequest:
    # Refreshes and repeated searches for the same time are one demand signal.
    db.execute(select(func.pg_advisory_xact_lock(user_id, station.id)))
    existing = db.scalar(
        select(UnmetRequest)
        .where(
            UnmetRequest.station_id == station.id,
            UnmetRequest.user_id == user_id,
            UnmetRequest.connector == connector,
            func.lower(UnmetRequest.requested_slot) == slot.lower,
        )
        .order_by(UnmetRequest.id.desc())
        .limit(1)
    )
    if existing is not None:
        return existing
    unmet = UnmetRequest(
        station_id=station.id,
        user_id=user_id,
        requested_slot=slot,
        connector=connector,
        reason=reason,
        suggested_station_id=alternative.station.id if alternative else None,
        created_at=clock.now(),
    )
    db.add(unmet)
    db.flush()
    events.queue_event(
        db,
        "unmet_request",
        station.id,
    )
    return unmet


def announce(db: Session, charger: Charger, reservation: Reservation, **extra) -> None:
    events.queue_event(
        db,
        "reservation",
        charger.station_id,
        reservation_id=reservation.id,
        charger_id=charger.id,
        status=reservation.status.value,
        slot_start=reservation.slot.lower.isoformat(),
        slot_end=reservation.slot.upper.isoformat(),
        **extra,
    )


def _lock_reservation(db: Session, reservation_id: int) -> tuple[Charger, Reservation]:
    charger_id = db.scalar(select(Reservation.charger_id).where(Reservation.id == reservation_id))
    charger = availability.lock_charger(db, charger_id)  # also flushes
    reservation = db.execute(
        select(Reservation)
        .where(Reservation.id == reservation_id)
        .with_for_update()
        .execution_options(populate_existing=True)
    ).scalar_one()
    return charger, reservation


def _own_booked(db: Session, user: User, reservation_id: int) -> tuple[Charger, Reservation]:
    owner = db.scalar(select(Reservation.user_id).where(Reservation.id == reservation_id))
    if owner != user.id:
        raise BookingError("Reservation not found", 404)
    charger, reservation = _lock_reservation(db, reservation_id)
    if reservation.status != ReservationStatus.BOOKED:
        raise BookingError(f"Reservation is {reservation.status.value}")
    if clock.now() > reservation.slot.lower + rules.grace:
        raise BookingError("Reservation has expired: the grace period is over")
    return charger, reservation


def cancel(db: Session, user: User, reservation_id: int) -> Reservation:
    """Refunded before the slot starts; a late cancel keeps the deposit."""
    charger, reservation = _own_booked(db, user, reservation_id)
    reservation.status = ReservationStatus.CANCELLED
    db.flush()
    if clock.now() < reservation.slot.lower:
        get_provider().refund(db, reservation)
    else:
        get_provider().keep(db, reservation)
    status.refresh(db, charger)
    announce(db, charger, reservation)
    return reservation


def check_in(
    db: Session,
    user: User,
    reservation_id: int,
    qr_token: str | None = None,
    *,
    bay_code: str | None = None,
) -> Reservation:
    """Check in with the booking's QR token, or with the QR printed at the booked bay."""
    charger, reservation = _own_booked(db, user, reservation_id)
    if bay_code is not None:
        scanned = bay_codes.charger_for(bay_code)
        if scanned is None:
            raise BookingError("This is not an EVConnect charger QR code", 422)
        if scanned != charger.id:
            raise BookingError(
                f"This QR code belongs to a different charger. Your booking is on {charger.code}",
                403,
            )
    elif qr_token is None or not secrets.compare_digest(
        qr_token.encode(), reservation.qr_token.encode()
    ):
        raise BookingError("Wrong QR code for this reservation", 403)
    opens = reservation.slot.lower - timedelta(minutes=rules.checkin_opens_before_minutes)
    if clock.now() < opens:
        raise BookingError(f"Check-in opens at {clock.local(opens):%H:%M}")
    if charger.status in availability.UNUSABLE:
        raise BookingError(f"The charger is {charger.status.value}")
    if availability.open_session(db, charger.id) is not None or charger.bay_occupied_since:
        raise BookingError("The charger is still in use")

    reservation.status = ReservationStatus.CHECKED_IN
    plan = reservation.charging_plan
    charge_end = reservation.slot.upper
    if plan.get("charging_minutes"):
        charge_end = min(charge_end, clock.now() + timedelta(minutes=plan["charging_minutes"]))
    session = sessions.start(
        db,
        charger,
        expected_end=charge_end,
        reservation=reservation,
        energy_requested_kwh=reservation.charging_plan.get("energy_kwh"),
    )
    announce(db, charger, reservation)
    events.queue_remote_start(db, charger.ocpp_id, sessions.id_tag(session))
    return reservation


def expire_overdue(db: Session) -> int:
    """Expire unclaimed bookings once the grace period has passed. The deposit is kept."""
    cutoff = clock.now() - rules.grace
    ids = db.scalars(
        select(Reservation.id)
        .where(Reservation.status == ReservationStatus.BOOKED, availability.slot_start() < cutoff)
        .order_by(Reservation.charger_id)
    ).all()
    expired = 0
    for reservation_id in ids:
        charger, reservation = _lock_reservation(db, reservation_id)
        if reservation.status != ReservationStatus.BOOKED:
            continue
        reservation.status = ReservationStatus.EXPIRED
        db.flush()
        get_provider().keep(db, reservation)
        status.refresh(db, charger)
        announce(db, charger, reservation)
        expired += 1
    return expired
