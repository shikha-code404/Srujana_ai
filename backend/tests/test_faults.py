from helpers import at, book, charger, payment_status, station
from sqlalchemy import select

from app.models import UnmetRequest
from app.models.enums import ChargerStatus, ReservationStatus, UnmetReason
from app.services import faults


def test_fault_moves_the_booking_to_a_spare_charger(seeded, clock):
    reservation = book(seeded, "Khalapur", at(15, 30)).reservation
    broken = charger(seeded, "K1", "Khalapur")

    result = faults.report_fault(seeded, broken.id)

    assert result.moved == [reservation]
    assert reservation.charger_id == charger(seeded, "K2", "Khalapur").id
    assert reservation.status == ReservationStatus.BOOKED
    assert payment_status(seeded, reservation) == "held"
    assert broken.status == ChargerStatus.FAULTY


def test_fault_cancels_and_refunds_without_a_spare(seeded, clock):
    reservation = book(seeded, "Lonavala", at(15, 30)).reservation
    book(seeded, "Lonavala", at(15, 30), "sneha@demo")

    result = faults.report_fault(seeded, reservation.charger_id)

    assert result.cancelled == [reservation]
    assert reservation.status == ReservationStatus.CANCELLED
    assert payment_status(seeded, reservation) == "refunded"
    unmet = seeded.scalar(select(UnmetRequest))
    assert unmet.reason == UnmetReason.CHARGER_FAULTY
    assert unmet.suggested_station_id == station(seeded, "Khalapur").id


def test_repair_returns_the_charger_to_service(seeded, clock):
    broken = charger(seeded, "L1", "Lonavala")
    faults.report_fault(seeded, broken.id)

    faults.repair(seeded, broken.id)

    assert broken.status == ChargerStatus.AVAILABLE
