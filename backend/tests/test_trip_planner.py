from datetime import timedelta
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from helpers import at

from app.api.v1 import trips
from app.models.enums import Connector
from app.services.traffic import LiveEta
from app.services.trip_estimates import Schedule


def request(**overrides):
    values = dict(
        origin_lat=18.5308,
        origin_lng=73.8475,
        destination_lat=19.076,
        destination_lng=72.8777,
        mode="intercity",
        battery_percent=90,
        full_range_km=300,
        average_speed_kmh=60,
        depart_at=at(15),
    )
    return trips.TripInput(**{**values, **overrides})


def plan(monkeypatch, body, rows=()):
    monkeypatch.setattr(trips, "active_vehicle", lambda *_: None)
    db = SimpleNamespace(execute=lambda _: SimpleNamespace(all=lambda: rows))
    return trips.plan_trip(body, db, SimpleNamespace(id=1))


@pytest.mark.parametrize(
    "overrides",
    [
        {"origin_lat": 17.2},
        {"destination_lng": 75},
        {"mode": "pune"},
        {"destination_lat": 18.5308, "destination_lng": 73.8475},
        {"depart_at": at(12)},
    ],
)
def test_invalid_trip_rejected_before_routing(clock, monkeypatch, overrides):
    with pytest.raises(HTTPException) as exc:
        plan(monkeypatch, request(**overrides))
    assert exc.value.status_code == 422


def test_departure_traffic_waits_and_ranked_pins(clock, monkeypatch):
    def station(i):
        bay = SimpleNamespace(id=i, status="available", connector=Connector.CCS2, price_per_kwh=15)
        return SimpleNamespace(id=i, name=f"Stop {i}", chargers=[bay])

    rows = [(station(i), 18.5308 + 0.05 * i, 73.8475 - 0.1 * i) for i in range(5)]
    rows.append((station(5), 19.076, 72.8777))
    geometry = [[lng, lat] for _, lat, lng in rows]
    monkeypatch.setattr(trips, "road_options", lambda *a, **kw: [(140, geometry), (155, geometry)])
    times = []

    def traffic(a, b, departure):
        times.append(departure)
        return LiveEta(140, 210, 140, 70)

    monkeypatch.setattr(trips, "live_eta", traffic)

    def matrix(points):
        assert len(points) == 6
        distances = [0, 20, 40, 60, 80, 140]
        return [[abs(a - b) for a in distances] for b in distances]

    monkeypatch.setattr(trips, "road_matrix", matrix)
    schedules = {i: Schedule([]) for i in range(1, 5)}
    schedules[4] = Schedule([(at(16, 45), at(17, 30))])
    monkeypatch.setattr(trips, "load_schedules", lambda *_: schedules)
    result = plan(monkeypatch, request(), rows)
    assert [s.station_id for s in result.recommendations] == [3, 2, 1]
    assert result.stops[0].arrival_at == at(15) + timedelta(minutes=90)
    assert result.stops[0].lat == rows[3][1]
    assert result.travel_minutes == 210
    later = plan(monkeypatch, request(depart_at=at(16)), rows)
    assert later.recommendations[0].station_id == 4
    assert times == [at(15), at(16)]
    other = plan(monkeypatch, request(route_index=1), rows)
    assert other.route_distances_km == [140, 155]
    assert other.travel_minutes == 155 and other.eta_source == "Driver average speed"
    assert len(times) == 2
