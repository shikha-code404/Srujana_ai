from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from helpers import at, book
from sqlalchemy import func, select

from app.models import Reservation, UnmetRequest
from app.services import availability, events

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
