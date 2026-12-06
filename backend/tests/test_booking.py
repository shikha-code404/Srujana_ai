import pytest
from helpers import at, book, charger, payment_status, station, user
from sqlalchemy import func, select

from app.models import Charger, Reservation
from app.models.enums import ChargerStatus, Connector, ReservationStatus, UnmetReason
from app.services import availability, booking, sessions


@pytest.mark.parametrize(("now", "slot"), [((14, 5), (14, 15)), ((14, 0), (16, 15))])
def test_slot_outside_the_window_is_refused(seeded, clock, now, slot):
    clock.set(*now)  # 10 minutes ahead, then 2 h 15 min ahead

    with pytest.raises(booking.BookingError, match="between 15 and 120"):
        book(seeded, "Lonavala", at(*slot))


@pytest.mark.parametrize("slot", [(14, 15), (16, 0)])
def test_window_edges_are_accepted(seeded, clock, slot):
    assert book(seeded, "Lonavala", at(*slot)).reservation is not None


def test_misaligned_slot_is_refused(seeded, clock):
    with pytest.raises(booking.BookingError, match="every 15 minutes"):
        book(seeded, "Lonavala", at(15, 20))


def test_picks_highest_power_then_reports_unmet_with_alternative(seeded, clock):
    first = book(seeded, "Khalapur", at(15, 30)).reservation
    second = book(seeded, "Khalapur", at(15, 30), "sneha@demo").reservation
    third = book(seeded, "Khalapur", at(15, 45), "imran@demo")

    assert first.charger_id == charger(seeded, "K1", "Khalapur").id  # 60 kW
    assert second.charger_id == charger(seeded, "K2", "Khalapur").id  # 30 kW
    assert third.reservation is None
    assert third.unmet.reason == UnmetReason.ALL_FULL
    assert third.alternative.station.short_name == "Lonavala"
    assert third.alternative.distance_km == 25
    assert third.unmet.suggested_station_id == third.alternative.station.id


def test_alternative_to_a_full_lonavala_is_khalapur(seeded, clock):
    book(seeded, "Lonavala", at(15, 30))
    book(seeded, "Lonavala", at(15, 30), "imran@demo")

    outcome = book(seeded, "Lonavala", at(15, 30), "sneha@demo")

    assert outcome.alternative.station.short_name == "Khalapur"


def test_city_station_alternative_is_the_nearest(seeded, clock):
    for _ in range(2):  # Kothrud has two Type 2 chargers
        book(seeded, "Kothrud", at(15, 30), connector=Connector.TYPE2)

    outcome = book(seeded, "Kothrud", at(15, 30), connector=Connector.TYPE2)

    assert outcome.alternative.station.short_name != "Kothrud"
    assert 0 < outcome.alternative.distance_km < 5


def test_no_compatible_charger(seeded, clock):
    outcome = book(seeded, "Lonavala", at(15, 30), connector=Connector.CHADEMO)

    assert outcome.unmet.reason == UnmetReason.NONE_COMPATIBLE
    assert outcome.alternative is None


def test_all_compatible_chargers_down(seeded, clock):
    charger(seeded, "T1", "Talegaon").status = ChargerStatus.FAULTY
    seeded.flush()

    assert book(seeded, "Talegaon", at(15, 30)).unmet.reason == UnmetReason.CHARGER_FAULTY


@pytest.mark.parametrize(("station_name", "expected"), [("Khalapur", 2), ("Talegaon", 1)])
def test_database_constraint_backs_up_the_availability_check(
    seeded, clock, monkeypatch, station_name, expected
):
    # Simulate a lost race: the check says "free" although the charger is taken.
    monkeypatch.setattr(availability, "is_free_for_slot", lambda *args: True)

    outcomes = [book(seeded, station_name, at(15, 30)) for _ in range(3)]

    assert sum(o.reservation is not None for o in outcomes) == expected
    assert seeded.scalar(select(func.count()).select_from(Reservation)) == expected


def test_expiry_after_grace_keeps_the_deposit(seeded, clock):
    reservation = book(seeded, "Lonavala", at(15, 30)).reservation

    clock.set(15, 40)  # the grace period has not passed yet
    assert booking.expire_overdue(seeded) == 0
    clock.set(15, 41)
    assert booking.expire_overdue(seeded) == 1

    assert reservation.status == ReservationStatus.EXPIRED
    assert payment_status(seeded, reservation) == "kept"
    assert seeded.get(Charger, reservation.charger_id).status == ChargerStatus.AVAILABLE


@pytest.mark.parametrize(("when", "deposit"), [((15, 0), "refunded"), ((15, 35), "kept")])
def test_cancel(seeded, clock, when, deposit):
    reservation = book(seeded, "Lonavala", at(15, 30)).reservation
    clock.set(*when)

    booking.cancel(seeded, user(seeded, "rahul@demo"), reservation.id)

    assert reservation.status == ReservationStatus.CANCELLED
    assert payment_status(seeded, reservation) == deposit


def test_check_in_refunds_and_session_is_billed_at_slot_end(seeded, clock):
    rahul = user(seeded, "rahul@demo")
    reservation = book(seeded, "Lonavala", at(15, 30)).reservation
    token = reservation.qr_token
    clock.set(15, 0)
    with pytest.raises(booking.BookingError, match="opens at 15:15"):
        booking.check_in(seeded, rahul, reservation.id, token)
    clock.set(15, 20)
    with pytest.raises(booking.BookingError, match="Wrong QR"):
        booking.check_in(seeded, rahul, reservation.id, "nope")

    booking.check_in(seeded, rahul, reservation.id, token)

    assert reservation.status == ReservationStatus.CHECKED_IN
    assert payment_status(seeded, reservation) == "refunded"
    used = seeded.get(Charger, reservation.charger_id)
    assert used.status == ChargerStatus.CHARGING
    session = availability.open_session(seeded, used.id)
    assert session.expected_end_at == at(16, 0)

    clock.set(16, 0)
    assert sessions.close_overdue(seeded) == 1
    seeded.flush()
    assert reservation.status == ReservationStatus.COMPLETED
    assert (session.energy_kwh, float(session.revenue)) == (40, 880)
    assert used.status == ChargerStatus.OCCUPIED
    sessions.release_bay(seeded, used)
    assert used.status == ChargerStatus.AVAILABLE


def test_housekeeping_marks_a_charger_reserved_then_expires(seeded, clock):
    from app.jobs.scheduler import run_once

    reservation = book(seeded, "Lonavala", at(15, 30)).reservation
    lonavala = station(seeded, "Lonavala")
    clock.set(15, 15)
    run_once(seeded)
    assert seeded.get(Charger, reservation.charger_id).status == ChargerStatus.RESERVED

    clock.set(15, 41)
    assert run_once(seeded)["expired"] == 1
    assert {c.status for c in lonavala.chargers} == {ChargerStatus.AVAILABLE}
