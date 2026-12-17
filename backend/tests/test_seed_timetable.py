from datetime import datetime

from sqlalchemy import func, select

from app.core import clock
from app.models import Charger, ChargingSession, Reservation
from app.models.enums import ReservationStatus
from app.seed.timetable import DEFAULT_END, DEFAULT_START, seed_timetable, timetable
from app.services.trip_estimates import wait_minutes


def test_timetable_covers_december_and_concentrates_demand_at_peaks():
    bays = [f"SAMPLE-PH0{n}-B1" for n in range(1, 5)]
    slots = [
        slot for bay in bays for slot in timetable(DEFAULT_START, DEFAULT_END, bay, corridor=True)
    ]
    assert min(start.date() for start, _ in slots) == DEFAULT_START
    assert max(end.date() for _, end in slots) == DEFAULT_END
    assert all(end.hour <= 12 for _, end in slots if end.date() == DEFAULT_END)
    assert sum(start.hour == 9 for start, _ in slots) > 2 * sum(
        start.hour == 14 for start, _ in slots
    )


def test_timetable_reruns_and_affects_estimated_wait(seeded, monkeypatch):
    as_of = datetime(2026, 12, 16, 7, tzinfo=clock.IST)
    monkeypatch.setattr(clock, "now", lambda: as_of)
    bay = seeded.scalar(select(Charger).where(Charger.ocpp_id == "SAMPLE-PH02-B1"))
    arrival = next(
        start
        for start, _ in timetable(DEFAULT_START, DEFAULT_END, bay.ocpp_id, corridor=True)
        if start > as_of
    )
    assert wait_minutes(seeded, bay, arrival, 30) == 0

    counts = seed_timetable(seeded, DEFAULT_START, DEFAULT_END)
    seeded.flush()

    assert counts["timetable_bookings"] > counts["timetable_sessions"] > 0
    assert wait_minutes(seeded, bay, arrival, 30) > 0
    assert counts["timetable_unmet"] > 0
    assert (
        seeded.scalar(select(func.count()).select_from(ChargingSession))
        == counts["timetable_sessions"]
    )
    assert seed_timetable(seeded, DEFAULT_START, DEFAULT_END) == {
        "timetable_bookings": 0,
        "timetable_sessions": 0,
        "timetable_unmet": 0,
    }
    assert (
        seeded.scalar(
            select(func.count())
            .select_from(Reservation)
            .where(Reservation.status == ReservationStatus.BOOKED)
        )
        == counts["timetable_bookings"] - counts["timetable_sessions"]
    )
