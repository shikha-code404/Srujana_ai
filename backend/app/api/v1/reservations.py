from datetime import UTC, date, timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import select

from app.api.deps import DbSession, require_role
from app.core import clock
from app.core.rules import rules
from app.exhibition import TEAM
from app.models import ChargingSession, Station, UnmetRequest, User
from app.models.enums import Role
from app.repositories import reservations as reservations_repo
from app.schemas.booking import (
    AlternativeOut,
    BookingQuote,
    BookingResult,
    CheckIn,
    FinalBill,
    ReservationCreate,
    ReservationOut,
)
from app.services import availability, booking, charging, events
from app.services.compatibility import active_vehicle, matches
from app.services.payments import PaymentError

router = APIRouter()

Driver = Annotated[User, Depends(require_role(Role.DRIVER))]


def ready_to_book(user: Driver) -> User:
    if user.needs_vehicle:
        raise HTTPException(409, "Finish vehicle setup before booking")
    return user


ReadyDriver = Annotated[User, Depends(ready_to_book)]


def _out(row, db) -> ReservationOut:
    reservation, charger, station, payment = row
    session = db.scalar(
        select(ChargingSession)
        .where(ChargingSession.charger_id == charger.id)
        .order_by(ChargingSession.id.desc())
        .limit(1)
    )
    occupied = bool(
        charger.bay_occupied_since and session and session.reservation_id == reservation.id
    )
    reminder = None
    if occupied and session.ended_at:
        reminder = (
            "Charging complete. Please return, unplug and move your vehicle to release the bay."
        )
    elif (
        occupied
        and session.expected_end_at
        and session.expected_end_at - clock.now() <= timedelta(minutes=10)
    ):
        reminder = "Charging ends soon. Please return to the bay before your reserved time ends."
    bill = None
    if reservation.status == "completed":
        finished = db.scalars(
            select(ChargingSession).where(
                ChargingSession.reservation_id == reservation.id,
                ChargingSession.ended_at.is_not(None),
            )
        ).all()
        if finished:
            gross = sum(s.revenue for s in finished)
            applied = (
                payment.applied_amount if payment and payment.applied_amount is not None else 0
            )
            returned = (
                payment.amount - applied if payment and payment.applied_amount is not None else 0
            )
            bill = FinalBill(
                energy_kwh=round(sum(s.energy_kwh for s in finished), 3),
                total=gross,
                deposit_applied=applied,
                deposit_returned=returned,
                balance_due=max(0, gross - applied),
            )
    return ReservationOut(
        bill=bill,
        id=reservation.id,
        station_id=station.id,
        station_name=station.name,
        charger_id=charger.id,
        charger_code=charger.code,
        slot_start=reservation.slot.lower,
        slot_end=reservation.slot.upper,
        status=reservation.status,
        deposit_amount=float(reservation.deposit_amount),
        deposit_status=payment.status if payment else None,
        qr_token=reservation.qr_token,
        created_at=reservation.created_at,
        charging_plan=reservation.charging_plan or None,
        vehicle_snapshot=reservation.vehicle_snapshot,
        bay_occupied=occupied,
        charging_completed_at=session.ended_at
        if session and session.reservation_id == reservation.id
        else None,
        reminder=reminder,
    )


def _run(db, action):
    """Run a booking action in one transaction and turn failures into HTTP errors."""
    try:
        result = action()
        events.commit(db)
    except booking.BookingError as exc:
        raise HTTPException(exc.status_code, str(exc)) from exc
    except PaymentError as exc:
        raise HTTPException(502, "Payment provider unavailable; nothing was changed") from exc
    return result


@router.post("/quote", response_model=list[BookingQuote])
def quote(body: ReservationCreate, db: DbSession, user: ReadyDriver):
    station = db.get(Station, body.station_id)
    if station is None or not station.is_active:
        raise HTTPException(404, "Station not found")
    start = body.slot_start.astimezone(UTC)
    try:
        booking.validate_slot(start, clock.now())
    except booking.BookingError as error:
        raise HTTPException(error.status_code, str(error)) from error
    vehicle = active_vehicle(db, user.id)
    result, errors = [], []
    target = body.model_dump(
        include={"energy_kwh", "current_soc", "target_soc", "duration_minutes"}
    )
    for charger in station.chargers:
        if (
            charger.connector != body.connector
            or not matches(charger, vehicle)
            or (body.charger_id is not None and body.charger_id != charger.id)
        ):
            continue
        try:
            plan = charging.estimate(charger, vehicle, **target)
        except ValueError as error:
            errors.append(str(error))
            continue
        end = start + timedelta(minutes=plan["reserved_minutes"])
        available = availability.is_free_for_slot(db, charger, start, end)
        result.append(
            BookingQuote(
                charger_id=charger.id,
                charger_code=charger.code,
                available=available,
                slot_start=start,
                slot_end=end,
                deposit_amount=float(rules.deposit_amount) if available else None,
                plan=plan,
            )
        )
    if not result and errors:
        raise HTTPException(422, errors[0])
    return sorted(
        result, key=lambda q: (not q.available, q.plan.reserved_minutes, q.plan.price_per_kwh)
    )


@router.post(
    "",
    response_model=BookingResult,
    status_code=201,
    responses={200: {"model": BookingResult, "description": "No slot: logged as unmet demand"}},
)
def create_reservation(
    body: ReservationCreate, db: DbSession, user: ReadyDriver, response: Response
) -> BookingResult:
    """201 with a booking, or 200 with `unmet: true` and an alternative."""
    if user.email not in TEAM and clock.local(user.created_at).date() == date(2026, 12, 19):
        raise HTTPException(
            403,
            "Accounts created on 19 December 2026 (IST) can explore EVConnect but cannot "
            "make live bookings. Use the website sandbox to try a booking.",
        )
    # Free up slots whose grace period has just passed, in a transaction of its own.
    _run(db, lambda: booking.expire_overdue(db))
    outcome = _run(db, lambda: booking.create(db, user, **body.model_dump()))
    if outcome.reservation is not None:
        return BookingResult(
            unmet=False,
            reservation=_out(reservations_repo.get_row(db, outcome.reservation.id), db),
        )
    response.status_code = 200
    return _availability_result(outcome)


@router.post("/alternatives", response_model=BookingResult)
def find_alternatives(body: ReservationCreate, db: DbSession, user: ReadyDriver) -> BookingResult:
    """Recheck the requested window and find a compatible station without booking or payment."""
    _run(db, lambda: booking.expire_overdue(db))
    target = body.model_dump(exclude={"charger_id"})
    outcome = _run(db, lambda: booking.create(db, user, alternatives_only=True, **target))
    return _availability_result(outcome)


def _availability_result(outcome: booking.BookingOutcome) -> BookingResult:
    if outcome.unmet is None:
        return BookingResult(unmet=False)
    alternative = outcome.alternative
    return BookingResult(
        unmet=True,
        unmet_request_id=outcome.unmet.id,
        reason=outcome.unmet.reason,
        alternative=None
        if alternative is None
        else AlternativeOut(
            station_id=alternative.station.id,
            station_name=alternative.station.name,
            charger_id=alternative.charger.id,
            charger_code=alternative.charger.code,
            power_kw=alternative.charger.power_kw,
            distance_km=alternative.distance_km,
        ),
    )


@router.post("/unmet/{request_id}/distance")
def distance_feedback(request_id: int, db: DbSession, user: ReadyDriver) -> bool:
    item = db.get(UnmetRequest, request_id, with_for_update=True)
    if not item or item.user_id != user.id or item.suggested_station_id is None:
        raise HTTPException(404, "Suggestion unavailable")
    if not item.too_far:
        item.too_far = True
        events.queue_event(db, "unmet_request", item.station_id)
        events.commit(db)
    return True


@router.get("/me", response_model=list[ReservationOut])
def my_reservations(db: DbSession, user: Driver) -> list[ReservationOut]:
    return [_out(row, db) for row in reservations_repo.list_for_user(db, user.id)]


@router.post("/{reservation_id}/cancel", response_model=ReservationOut)
def cancel(reservation_id: int, db: DbSession, user: Driver) -> ReservationOut:
    _run(db, lambda: booking.cancel(db, user, reservation_id))
    return _out(reservations_repo.get_row(db, reservation_id), db)


@router.post("/{reservation_id}/check-in", response_model=ReservationOut)
def check_in(reservation_id: int, body: CheckIn, db: DbSession, user: Driver) -> ReservationOut:
    _run(
        db,
        lambda: booking.check_in(db, user, reservation_id, body.qr_token, bay_code=body.bay_code),
    )
    return _out(reservations_repo.get_row(db, reservation_id), db)
