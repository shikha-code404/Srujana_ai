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
        bay = SimpleNamespace(
            id=i, status="available", connector=Connector.CCS2, price_per_kwh=15, power_kw=50
        )
        return SimpleNamespace(id=i, name=f"Stop {i}", chargers=[bay])

    rows = [(station(i), 18.5308 + 0.05 * i, 73.8475 - 0.1 * i) for i in range(5)]
    rows.append((station(5), 19.076, 72.8777))
    geometry = [[lng, lat] for _, lat, lng in rows]
    times = []

    def traffic(a, b, departure):
        times.append(departure)
        return [LiveEta(140, 210, 140, 70, geometry), LiveEta(155, 170, 90, 80, geometry)]

    monkeypatch.setattr(trips, "live_routes", traffic)

    def matrix(points):
        if points[0] == (19.076, 72.8777):
            return [[0] + [0.1 + i * 10 for i in range(len(points) - 1)]]
        assert len(points) == 6
        distances = [0, 20, 40, 60, 80, 140]
        return [[abs(a - b) for a in distances] for b in distances]

    monkeypatch.setattr(trips, "road_matrix", matrix)
    schedules = {i: Schedule([]) for i in range(1, 6)}
    schedules[4] = Schedule([(at(16, 45), at(17, 30))])
    monkeypatch.setattr(trips, "load_schedules", lambda *_: schedules)
    result = plan(monkeypatch, request(), rows)
    assert [s.station_id for s in result.recommendations] == [3, 2, 1]
    assert result.stops[0].arrival_at == at(15) + timedelta(minutes=90)
    assert result.stops[0].lat == rows[3][1]
    assert result.travel_minutes == 210
    assert result.route_recommendation == "least_delay"
    assert result.destination_chargers[0].station_id == 5
    later = plan(monkeypatch, request(depart_at=at(16)), rows)
    assert later.recommendations[0].station_id == 4
    assert times == [at(15), at(16)]
    other = plan(monkeypatch, request(route_index=1), rows)
    assert other.route_distances_km == [140, 155]
    assert other.travel_minutes == 170 and other.eta_source == "TomTom live traffic"
    assert len(times) == 3


def test_prefers_reachable_route_and_uses_its_geometry(clock, monkeypatch):
    geometry = [[73.8475, 18.5308], [72.8777, 19.076]]
    shorter = [geometry[0], [73.4, 18.75], geometry[1]]
    monkeypatch.setattr(
        trips,
        "live_routes",
        lambda *a: [
            LiveEta(180, 120, 115, 5, geometry),
            LiveEta(130, 150, 135, 15, shorter),
        ],
    )
    result = plan(monkeypatch, request(battery_percent=65))
    assert result.enough_range and result.selected_route_index == 1
    assert result.route == shorter and result.travel_minutes == 150
    assert result.destination_soc == 21.67


def test_destination_ranking_uses_road_distance_and_a_free_bay(clock, monkeypatch):
    destination = (18.53, 73.85)
    rows = []
    for i in range(1, 7):
        bay = SimpleNamespace(
            id=i,
            status="available",
            connector=Connector.CCS2,
            price_per_kwh=15,
            power_kw=50,
        )
        rows.append(
            (SimpleNamespace(id=i, name=f"Station {i}", chargers=[bay]), 18.53 + i * 0.001, 73.85)
        )
    rows[0][0].chargers[0].status = "faulty"
    rows[1][0].chargers[0].connector = Connector.LECCS
    schedules = {i: Schedule([]) for i in range(3, 7)}
    schedules[3] = Schedule([(at(15), at(16))])
    monkeypatch.setattr(trips, "load_schedules", lambda *_: schedules)
    monkeypatch.setattr(
        trips,
        "road_matrix",
        lambda points: [
            [0]
            + [{3: 0.7, 4: 2, 5: 1.5, 6: 5}[round((lat - 18.53) * 1000)] for lat, _ in points[1:]]
        ],
    )
    chargers = trips.destination_chargers(None, rows, None, destination, at(15), 30)
    assert [c.station_id for c in chargers] == [3, 5]
    assert chargers[0].availability == "wait_expected"
    assert chargers[1].arrival_at == at(15) + timedelta(minutes=3)
    for i in (4, 5):
        rows[i - 1][0].chargers[0].status = "offline"
    fallback = trips.destination_chargers(None, rows, None, destination, at(15), 30)
    assert [(c.station_id, c.availability) for c in fallback] == [
        (3, "wait_expected"),
        (6, "expected_free"),
    ]


@pytest.mark.parametrize("battery, expected", [(30, True), (10, False)])
def test_destination_lookup_uses_physical_range(clock, monkeypatch, battery, expected):
    body = request(battery_percent=battery, full_range_km=100)
    monkeypatch.setattr(trips, "live_routes", lambda *_: [])
    monkeypatch.setattr(trips, "road_options", lambda *a, **kw: [trips.RoadRoute(16.54, [], 29)])
    monkeypatch.setattr(trips, "destination_chargers", lambda *_: [])
    result = plan(monkeypatch, body)
    assert not result.enough_range
    assert (result.destination_chargers is not None) == expected


def test_checks_alternate_route_when_a_charge_is_needed(clock, monkeypatch):
    geometry = [[73.8475, 18.5308], [72.8777, 19.076]]
    via_charger = [geometry[0], [73.4, 18.75], geometry[1]]
    monkeypatch.setattr(
        trips,
        "live_routes",
        lambda *a: [
            LiveEta(130, 100, 95, 5, geometry),
            LiveEta(140, 115, 105, 10, via_charger),
        ],
    )
    checked_distances = []

    def estimate(body, db, vehicle, rows, origin, destination, route, departure, enough):
        checked_distances.append(route.distance_km)
        if route.distance_km == 130:
            return {"stops": [], "journey_feasible": False}
        return {"stops": [], "journey_feasible": True}

    monkeypatch.setattr(trips, "journey_for_route", estimate)
    result = plan(monkeypatch, request(battery_percent=40))
    assert checked_distances == [130, 140]
    assert result.route_recommendation == "charging" and result.selected_route_index == 1
