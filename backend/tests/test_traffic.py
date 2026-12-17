"""TomTom live-traffic client and its use in trip plans. All HTTP is mocked."""

from datetime import UTC, datetime
from types import SimpleNamespace

import httpx
import pytest
from pydantic import SecretStr

from app.services import traffic

DEPART = datetime(2026, 12, 7, 9, 0, tzinfo=UTC)
A, B = (18.5308, 73.8475), (18.5912, 73.7389)
PAYLOAD = {
    "routes": [
        {
            "summary": {
                "lengthInMeters": 16000,
                "travelTimeInSeconds": 2400,
                "trafficDelayInSeconds": 600,
            },
            "legs": [{"points": [{"latitude": lat, "longitude": lng} for lat, lng in [A, B]]}],
        }
    ]
}


class FakeResponse:
    def __init__(self, status=200, payload=PAYLOAD):
        self.status_code, self._payload = status, payload

    def raise_for_status(self):
        if self.status_code >= 400:
            request = httpx.Request("GET", "https://api.tomtom.com")
            raise httpx.HTTPStatusError(
                "error", request=request, response=httpx.Response(self.status_code)
            )

    def json(self):
        return self._payload


@pytest.fixture
def tomtom(monkeypatch):
    settings = SimpleNamespace(
        TOMTOM_API_KEY=SecretStr("test-key"), TOMTOM_DAILY_SOFT_LIMIT=2000, REDIS_URL=None
    )
    monkeypatch.setattr(traffic, "get_settings", lambda: settings)
    traffic.store.reset()
    calls = []

    def respond(*responses):
        def fake_get(url, params, timeout):
            calls.append((url, params))
            result = responses[min(len(calls), len(responses)) - 1]
            if isinstance(result, Exception):
                raise result
            return result

        monkeypatch.setattr(traffic.httpx, "get", fake_get)

    yield SimpleNamespace(settings=settings, calls=calls, respond=respond)
    traffic.store.reset()


def test_parses_live_time_delay_and_speed(tomtom):
    tomtom.respond(FakeResponse())
    [eta] = traffic.live_routes(A, B, DEPART)
    assert (eta.distance_km, eta.travel_minutes, eta.delay_minutes) == (16, 40, 10)
    assert eta.no_traffic_minutes == 30
    assert eta.geometry == [[A[1], A[0]], [B[1], B[0]]]
    url, params = tomtom.calls[0]
    assert "/maps/orbis/routing/calculateRoute/18.5308,73.8475:18.5912,73.7389/json" in url
    assert params["apiVersion"] == 2 and params["traffic"] == "live"
    assert params["departAt"] == "2026-12-07T09:00:00+00:00"


def test_leave_now_and_route_alternatives(tomtom):
    broken = {"summary": PAYLOAD["routes"][0]["summary"]}
    alternative = {
        **PAYLOAD["routes"][0],
        "summary": {
            "lengthInMeters": 17000,
            "travelTimeInSeconds": 2040,
            "trafficDelayInSeconds": 120,
        },
        "legs": [
            {
                "points": [
                    {"latitude": A[0], "longitude": A[1]},
                    {"latitude": B[0] + 0.01, "longitude": B[1]},
                ]
            }
        ],
    }
    tomtom.respond(FakeResponse(payload={"routes": [PAYLOAD["routes"][0], broken, alternative]}))
    first, second = traffic.live_routes(A, B, None)
    assert (second.distance_km, second.travel_minutes, second.delay_minutes) == (17, 34, 2)
    assert first.geometry != second.geometry
    assert tomtom.calls[0][1]["departAt"] == "now"
    assert tomtom.calls[0][1]["maxAlternatives"] == 2


def test_cache_hit_skips_the_second_call(tomtom):
    tomtom.respond(FakeResponse())
    first = traffic.live_routes(A, B, DEPART)
    # Same rounded points and the same five-minute departure bucket.
    again = traffic.live_routes((18.530801, 73.847499), B, DEPART.replace(minute=3))
    assert first == again and len(tomtom.calls) == 1


@pytest.mark.parametrize(
    "response",
    [FakeResponse(status=429), httpx.ReadTimeout("slow"), FakeResponse(payload={"routes": []})],
    ids=["rate-limited", "timeout", "malformed"],
)
def test_failures_fall_back_to_none(tomtom, response):
    tomtom.respond(response)
    assert traffic.live_routes(A, B, DEPART) == []


def test_soft_limit_stops_calls(tomtom):
    tomtom.settings.TOMTOM_DAILY_SOFT_LIMIT = 1
    tomtom.respond(FakeResponse())
    assert traffic.live_routes(A, B, DEPART)
    assert traffic.live_routes(B, A, DEPART) == []
    assert len(tomtom.calls) == 1


def test_missing_key_never_calls(tomtom):
    tomtom.settings.TOMTOM_API_KEY = None
    tomtom.respond(FakeResponse())
    assert traffic.live_routes(A, B, DEPART) == [] and not tomtom.calls


def test_effective_speed_replaces_driver_speed_in_the_journey():
    from app.services.route_planning import choose_journey

    body = SimpleNamespace(battery_percent=80, full_range_km=100, average_speed_kmh=60)
    common = (body, None, [], [[0, 30], [30, 0]], {}, 30, DEPART)
    assert choose_journey(*common)["total_journey_minutes"] == 30
    # Leg and stop-arrival minutes share this speed: 30 km at 20 km/h.
    assert choose_journey(*common, speed_kmh=20)["total_journey_minutes"] == 90


def test_trip_uses_live_traffic_and_falls_back(client, monkeypatch):
    from app.api.v1 import trips

    geometry = [[A[1], A[0]], [B[1], B[0]]]
    monkeypatch.setattr(trips, "road_options", lambda *a, **kw: [trips.RoadRoute(16, geometry, 26)])
    monkeypatch.setattr(trips, "destination_chargers", lambda *a: [])
    monkeypatch.setattr(trips, "corridor_candidates", lambda rows, geometry, vehicle: [])
    live = traffic.LiveEta(16, 40, 30, 10, geometry)
    monkeypatch.setattr(trips, "live_routes", lambda *a: [live])
    login = {"email": "rahul@demo", "password": "demo1234"}
    token = client.post("/api/v1/auth/login", json=login).json()["access_token"]
    bearer = {"Authorization": f"Bearer {token}"}
    body = {
        "origin_lat": A[0],
        "origin_lng": A[1],
        "destination_lat": B[0],
        "destination_lng": B[1],
        "mode": "pune",
        "battery_percent": 80,
        "full_range_km": 150,
    }
    result = client.post("/api/v1/trips", headers=bearer, json=body).json()
    assert result["eta_source"] == "TomTom live traffic"
    assert (result["travel_minutes"], result["traffic_delay_minutes"]) == (40, 10)
    assert result["no_traffic_minutes"] == 30 and result["total_journey_minutes"] == 40
    assert "TomTom live traffic" in result["assumptions"]

    monkeypatch.setattr(trips, "live_routes", lambda *a: [])
    result = client.post("/api/v1/trips", headers=bearer, json=body).json()
    assert result["eta_source"] == "Road-network estimate"
    assert result["travel_minutes"] == 26
    assert result["traffic_delay_minutes"] is None
