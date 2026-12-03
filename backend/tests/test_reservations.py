from datetime import UTC, datetime, timedelta
from uuid import uuid4

import pytest
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import Range
from sqlalchemy.exc import IntegrityError

from app.models import Charger, Reservation, User
from app.models.enums import ReservationStatus

START = datetime(2027, 1, 15, 10, 0, tzinfo=UTC)
ACTIVE = [ReservationStatus.BOOKED, ReservationStatus.CHECKED_IN]


def _reserve(db, charger_id, offset_min, status=ReservationStatus.BOOKED, length_min=30):
    start = START + timedelta(minutes=offset_min)
    reservation = Reservation(
        charger_id=charger_id,
        user_id=db.scalar(select(User.id).where(User.email == "rahul@demo")),
        slot=Range(start, start + timedelta(minutes=length_min)),
        status=status,
        deposit_amount=100,
        qr_token=uuid4().hex,
    )
    with db.begin_nested():
        db.add(reservation)
    return reservation


def _charger_ids(db):
    return db.scalars(select(Charger.id).order_by(Charger.id).limit(2)).all()


@pytest.mark.parametrize("first", ACTIVE)
@pytest.mark.parametrize("second", ACTIVE)
def test_overlapping_active_reservations_are_rejected(seeded, first, second):
    charger, _ = _charger_ids(seeded)
    _reserve(seeded, charger, 0, first)

    with pytest.raises(IntegrityError, match="ex_reservations_active_overlap"):
        _reserve(seeded, charger, 15, second)


def test_adjacent_and_other_charger_slots_are_allowed(seeded):
    first, other = _charger_ids(seeded)
    _reserve(seeded, first, 0)
    _reserve(seeded, first, 30)  # [10:30, 11:00) touches but does not overlap
    _reserve(seeded, other, 0)


@pytest.mark.parametrize(
    "inactive",
    [ReservationStatus.CANCELLED, ReservationStatus.EXPIRED, ReservationStatus.COMPLETED],
)
def test_inactive_reservations_do_not_block(seeded, inactive):
    charger, _ = _charger_ids(seeded)
    _reserve(seeded, charger, 0, inactive)
    _reserve(seeded, charger, 0)


def test_empty_slot_is_rejected(seeded):
    charger, _ = _charger_ids(seeded)

    with pytest.raises(IntegrityError, match="slot_bounded"):
        _reserve(seeded, charger, 0, length_min=0)
