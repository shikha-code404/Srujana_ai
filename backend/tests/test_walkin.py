import pytest
from helpers import at, book, station

from app.models.enums import ChargerStatus, Connector
from app.services import walkin


@pytest.fixture
def lonavala_booked(seeded, clock):
    """Both Lonavala chargers booked for 3:30 PM."""
    book(seeded, "Lonavala", at(15, 30))
    book(seeded, "Lonavala", at(15, 30), "sneha@demo")
    return station(seeded, "Lonavala")


def test_accepted_when_it_ends_five_minutes_before_the_booking(seeded, clock, lonavala_booked):
    clock.set(15, 3)  # 22 minutes: ends 15:25

    result = walkin.start_at_station(seeded, lonavala_booked, Connector.CCS2, 20)

    assert result.charger.code == "L1"
    assert result.predicted_minutes == 22
    assert result.session.expected_end_at == at(15, 25)
    assert result.charger.status == ChargerStatus.CHARGING


def test_refused_when_it_would_end_too_close(seeded, clock, lonavala_booked):
    clock.set(15, 4)  # ends 15:26, only 4 minutes before

    result = walkin.start_at_station(seeded, lonavala_booked, Connector.CCS2, 20)

    assert result.session is None
    assert [r.charger.code for r in result.rejected] == ["L1", "L2"]
    assert all("before the 15:30 reservation" in r.reason for r in result.rejected)


def test_every_rejected_charger_has_a_reason(seeded, clock):
    pune = station(seeded, "Pune")
    walkin.start_at_station(seeded, pune, Connector.CCS2, 20)

    result = walkin.start_at_station(seeded, pune, Connector.CCS2, 20)

    assert result.charger.code == "P2"
    assert {r.charger.code: r.reason for r in result.rejected} == {
        "P1": "charger is in use",
        "P3": "incompatible connector",
        "P4": "incompatible connector",
    }


def test_running_walk_in_blocks_a_booking_that_starts_too_soon(seeded, clock):
    # 20 kWh on Talegaon's 30 kW charger: 44 minutes, until 14:44.
    walkin.start_at_station(seeded, station(seeded, "Talegaon"), Connector.CCS2, 20)

    assert book(seeded, "Talegaon", at(14, 45)).reservation is None
    assert book(seeded, "Talegaon", at(15, 0)).reservation is not None


def test_trip_wait_covers_turnaround_and_overdue_walk_in(seeded, clock):
    from app.services.trip_estimates import wait_minutes

    result = walkin.start_at_station(seeded, station(seeded, "Talegaon"), Connector.CCS2, 20)
    assert wait_minutes(seeded, result.charger, at(14, 45), 30) == 4
    clock.set(14, 44)
    assert wait_minutes(seeded, result.charger, at(15, 0), 30) is None
    assert book(seeded, "Talegaon", at(15, 0)).reservation is None
