from datetime import timedelta

from helpers import at, charger, station, user
from sqlalchemy import func, select

from app.demo.showcase import TRAFFIC_EMAIL, prepare_traffic, seed_inventory
from app.models import Charger, Reservation
from app.models.enums import Connector
from app.services import availability, booking
from app.services.compatibility import active_vehicle, matches


def test_showcase_accounts_and_traffic_are_repeatable(seeded, clock):
    seed_inventory(seeded)
    seed_inventory(seeded)
    scooter = user(seeded, "scooter@demo")
    car = user(seeded, "car@demo")
    scooter_profile = active_vehicle(seeded, scooter.id)
    assert scooter_profile.model == "450X"
    assert active_vehicle(seeded, car.id).model == "Nexon.ev"
    bays = seeded.scalars(select(Charger).where(Charger.ocpp_id.startswith("SHOWCASE-"))).all()
    assert len(bays) == 8
    assert not matches(charger(seeded, "SHOW-2W-V", "Kothrud"), scooter_profile)
    assert matches(charger(seeded, "SHOW-2W-A", "Kothrud"), scooter_profile)
    start, _ = prepare_traffic(seeded)
    assert start == at(14, 30)
    prepare_traffic(seeded)
    synthetic = user(seeded, TRAFFIC_EMAIL)
    assert (
        seeded.scalar(
            select(func.count()).select_from(Reservation).where(Reservation.user_id == synthetic.id)
        )
        == 3
    )
    for driver, place, connector in [
        (scooter, "Deccan Gymkhana", Connector.LECCS),
        (car, "Lonavala", Connector.CCS2),
    ]:
        refusal = booking.create(seeded, driver, station(seeded, place).id, connector, start)
        assert refusal.unmet is not None and refusal.alternative is not None
        assert availability.is_free_for_slot(
            seeded, refusal.alternative.charger, start, start + timedelta(minutes=30)
        )
        if driver == car:
            assert refusal.alternative.station.short_name == "Kamshet"


def test_exhibition_rolls_passes_without_duplicate_or_payment(seeded, clock):
    from app.demo.exhibition import stage_passes
    from app.models import Payment

    seed_inventory(seeded)
    for hour, minute in [(9, 0), (9, 11), (9, 28), (12, 7), (16, 59)]:
        clock.set(hour, minute)
        booking.expire_overdue(seeded)
        stage_passes(seeded)
        stage_passes(seeded)
        active = seeded.scalars(
            select(Reservation).where(
                Reservation.status == "booked", Reservation.qr_token.startswith("exhibition-")
            )
        ).all()
        assert {r.user_id for r in active} == {
            user(seeded, "car@demo").id,
            user(seeded, "scooter@demo").id,
        }
        assert len(active) == 2
        assert all(
            clock() - timedelta(minutes=10) <= r.slot.lower <= clock() + timedelta(minutes=15)
            for r in active
        )
    assert seeded.scalar(select(func.count()).select_from(Payment)) == 0


def test_exhibition_outside_hours_skips_database(monkeypatch, clock):
    from app.demo.exhibition import refresh_exhibition

    def unexpected_session():
        raise AssertionError("Outside exhibition hours")

    monkeypatch.setattr("app.demo.exhibition.SessionLocal", unexpected_session)
    for hour, minute in [(8, 59), (17, 0)]:
        clock.set(hour, minute)
        refresh_exhibition(clock().date())
    clock.set(12)
    refresh_exhibition(clock().date() + timedelta(days=1))
