from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from helpers import at, book, station
from sqlalchemy import func, select

from app.models import ChargingSession, Reservation, UnmetRequest
from app.models.enums import Connector
from app.services import availability, events, walkin

REQUESTS = 10


@pytest.mark.parametrize("trust_check", [False, True], ids=["normal", "constraint-only"])
def test_ten_concurrent_requests_for_one_slot(live_db, clock, monkeypatch, trust_check):
    if trust_check:
        # Remove the availability check, leaving only the lock and the database constraint.
        monkeypatch.setattr(availability, "is_free_for_slot", lambda *args: True)
    barrier = Barrier(REQUESTS)

    def attempt(_):
        with live_db() as db:
            barrier.wait(timeout=30)
            outcome = book(db, "Talegaon", at(15, 30))  # exactly one CCS2 charger
            events.commit(db)
            return outcome.reservation is not None

    with ThreadPoolExecutor(REQUESTS) as pool:
        results = list(pool.map(attempt, range(REQUESTS)))

    assert sum(results) == 1
    with live_db() as db:
        assert db.scalar(select(func.count()).select_from(Reservation)) == 1
        # All nine refusals represent one driver's demand for this same window.
        assert db.scalar(select(func.count()).select_from(UnmetRequest)) == 1


def test_walkin_racing_advance_booking_can_only_claim_bay_once(live_db, clock):
    # The walk-in needs 44 minutes plus five to clear the bay. A 14:45 slot conflicts.
    barrier = Barrier(2)

    def attempt(is_walkin):
        with live_db() as db:
            site = station(db, "Talegaon")
            barrier.wait(timeout=30)
            if is_walkin:
                accepted = walkin.start_at_station(db, site, Connector.CCS2, 20).session is not None
            else:
                accepted = book(db, "Talegaon", at(14, 45)).reservation is not None
            events.commit(db)
            return accepted

    with ThreadPoolExecutor(2) as pool:
        assert sum(pool.map(attempt, (True, False))) == 1
    with live_db() as db:
        bookings = db.scalar(select(func.count()).select_from(Reservation))
        sessions = db.scalar(select(func.count()).select_from(ChargingSession))
        assert bookings + sessions == 1
