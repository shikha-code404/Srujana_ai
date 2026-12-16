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
            assert refusal.alternative.station.short_name == "Khalapur"
