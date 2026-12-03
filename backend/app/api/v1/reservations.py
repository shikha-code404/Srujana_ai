from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response

from app.api.deps import DbSession, require_role
from app.models import User
from app.models.enums import Role
from app.repositories import reservations as reservations_repo
from app.schemas.booking import (
    AlternativeOut,
    BookingResult,
    CheckIn,
    ReservationCreate,
    ReservationOut,
)
from app.services import booking, events
from app.services.payments import PaymentError

router = APIRouter()

Driver = Annotated[User, Depends(require_role(Role.DRIVER))]


def _out(row) -> ReservationOut:
    reservation, charger, station, deposit_status = row
    return ReservationOut(
        id=reservation.id,
        station_id=station.id,
        station_name=station.name,
        charger_id=charger.id,
        charger_code=charger.code,
        slot_start=reservation.slot.lower,
        slot_end=reservation.slot.upper,
        status=reservation.status,
        deposit_amount=float(reservation.deposit_amount),
        deposit_status=deposit_status,
        qr_token=reservation.qr_token,
        created_at=reservation.created_at,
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


@router.post(
    "",
    response_model=BookingResult,
    status_code=201,
    responses={200: {"model": BookingResult, "description": "No slot: logged as unmet demand"}},
)
def create_reservation(
    body: ReservationCreate, db: DbSession, user: Driver, response: Response
) -> BookingResult:
    """201 with a booking, or 200 with `unmet: true` and an alternative."""
    # Free up slots whose grace period has just passed, in a transaction of its own.
    _run(db, lambda: booking.expire_overdue(db))
    outcome = _run(
        db, lambda: booking.create(db, user, body.station_id, body.connector, body.slot_start)
    )
    if outcome.reservation is not None:
        return BookingResult(
            unmet=False,
            reservation=_out(reservations_repo.get_row(db, outcome.reservation.id)),
        )
    response.status_code = 200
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


@router.get("/me", response_model=list[ReservationOut])
def my_reservations(db: DbSession, user: Driver) -> list[ReservationOut]:
    return [_out(row) for row in reservations_repo.list_for_user(db, user.id)]


@router.post("/{reservation_id}/cancel", response_model=ReservationOut)
def cancel(reservation_id: int, db: DbSession, user: Driver) -> ReservationOut:
    _run(db, lambda: booking.cancel(db, user, reservation_id))
    return _out(reservations_repo.get_row(db, reservation_id))


@router.post("/{reservation_id}/check-in", response_model=ReservationOut)
def check_in(reservation_id: int, body: CheckIn, db: DbSession, user: Driver) -> ReservationOut:
    _run(db, lambda: booking.check_in(db, user, reservation_id, body.qr_token))
    return _out(reservations_repo.get_row(db, reservation_id))
