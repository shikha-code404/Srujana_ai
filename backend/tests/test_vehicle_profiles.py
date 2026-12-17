from datetime import date

from app.api.v1.stations import amenities_rating
from app.models import DriverVehicle
from app.models.enums import Connector
from app.services.compatibility import matches

VEHICLE = {
    "vehicle_class": "4W",
    "brand": "MG",
    "model": "Comet EV",
    "variant": "manual",
    "model_year": 2024,
    "connectors": ["Type 2"],
    "full_range_km": 150,
}


def headers(client, email="rahul@demo"):
    response = client.post("/api/v1/auth/login", json={"email": email, "password": "demo1234"})
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


def test_register_profile_is_private_and_matching_is_enforced(client, clock):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "name": "New Driver",
            "email": "driver@example.com",
            "password": "long-secret-123",
            "vehicle": VEHICLE,
            "role": "admin",
        },
    )
    assert response.status_code == 201
    bearer = {"Authorization": f"Bearer {response.json()['access_token']}"}
    assert client.get("/api/v1/auth/me", headers=bearer).json()["role"] == "driver"
    assert client.get("/api/v1/auth/vehicles", headers=headers(client)).json() == []
    listed = client.get("/api/v1/stations", headers=bearer).json()
    assert listed and all(s["price_from"] is not None for s in listed)
    lonavala = next(
        s for s in client.get("/api/v1/stations").json() if s["short_name"] == "Lonavala"
    )
    detail = client.get(f"/api/v1/stations/{lonavala['id']}", headers=bearer).json()
    assert all(c["compatible"] is False for c in detail["chargers"])
    from helpers import at

    booking = client.post(
        "/api/v1/reservations",
        headers=bearer,
        json={
            "station_id": lonavala["id"],
            "connector": "CCS2",
            "slot_start": at(15, 30).isoformat(),
        },
    )
    assert booking.status_code == 200
    assert booking.json()["unmet"] is True
    assert booking.json()["alternative"] is None
    assert (
        client.post(
            "/api/v1/auth/register",
            json={
                "name": "Another",
                "email": "DRIVER@example.com",
                "password": "long-secret-123",
                "vehicle": VEHICLE,
            },
        ).status_code
        == 409
    )


def test_vehicle_update_validation_and_operator_access(client):
    bearer = headers(client)
    assert client.post("/api/v1/auth/vehicles", headers=bearer, json=VEHICLE).status_code == 201
    invalid = {**VEHICLE, "model_year": date.today().year + 1}
    assert client.post("/api/v1/auth/vehicles", headers=bearer, json=invalid).status_code == 422
    assert (
        client.post(
            "/api/v1/auth/vehicles", headers=bearer, json={**VEHICLE, "battery_health_pct": 90}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/auth/vehicles", headers=headers(client, "meera@demo"), json=VEHICLE
        ).status_code
        == 403
    )
    assert client.get("/api/v1/auth/vehicles").status_code == 401


def test_two_wheeler_brand_and_model_rules():
    from app.models import Charger

    vehicle = DriverVehicle(vehicle_class="2W", brand="Ather", model="450", connectors=["LECCS"])
    charger = Charger(connector=Connector.LECCS, supported_brands=["ather"], supported_models=[])
    assert matches(charger, vehicle)
    charger.supported_brands = ["Other"]
    assert not matches(charger, vehicle)
    charger.supported_brands = ["Ather"]
    charger.supported_models = ["Rizta"]
    assert not matches(charger, vehicle)
    assert not matches(charger, None)


def test_amenities_are_an_assessment_with_freshness():
    assert amenities_rating([]) == "Not assessed"
    place = {
        "category": "food",
        "walk_minutes": 5,
        "visit_minutes": 30,
        "checked_on": date.today().isoformat(),
    }
    assert amenities_rating([place]) == "Basic"
    assert amenities_rating([place, {**place, "category": "park"}]) == "Good"
    assert amenities_rating([{**place, "checked_on": "2020-01-01"}]) == "Not assessed"


def test_pune_trip_distance_and_two_wheeler_restriction(client):
    bearer = headers(client)
    vehicle = {
        **VEHICLE,
        "vehicle_class": "2W",
        "brand": "Ather",
        "model": "450",
        "connectors": ["LECCS"],
        "full_range_km": 80,
    }
    assert client.post("/api/v1/auth/vehicles", headers=bearer, json=vehicle).status_code == 201
    body = {
        "origin_lat": 18.53,
        "origin_lng": 73.84,
        "destination_lat": 18.59,
        "destination_lng": 73.73,
        "mode": "pune",
        "battery_percent": 60,
        "full_range_km": 80,
        "average_speed_kmh": 35,
        "permitted_road_distance_km": 20,
    }
    result = client.post("/api/v1/trips", headers=bearer, json=body)
    assert result.status_code == 200
    assert result.json()["reachable_km"] == 36
    assert result.json()["travel_minutes"] == 34
    assert (
        client.post("/api/v1/trips", headers=bearer, json={**body, "mode": "intercity"}).status_code
        == 422
    )


def test_operator_support_requires_ownership_and_two_wheeler_brands(client):
    operator = headers(client, "meera@demo")
    stations = client.get("/api/v1/operator/stations", headers=operator).json()
    station = stations[0]["id"]
    body = {
        "code": "DEMO-TEST",
        "connector": "LECCS",
        "charger_type": "DC",
        "power_kw": 3,
        "price_per_kwh": "12",
    }
    url = f"/api/v1/operator/stations/{station}/chargers"
    assert client.post(url, headers=operator, json=body).status_code == 422
    body["supported_brands"] = ["Ather"]
    assert client.post(url, headers=headers(client), json=body).status_code == 403
    assert client.post(url, headers=operator, json=body).status_code == 201
    assert (
        client.post(
            f"/api/v1/operator/stations/{station}/nearby",
            headers=headers(client),
            json={"places": []},
        ).status_code
        == 403
    )


def test_wait_estimate_accounts_for_reserved_time(seeded, clock):
    from helpers import at, book, charger

    from app.services.trip_estimates import wait_minutes

    book(seeded, "Lonavala", at(15, 30))
    bay = charger(seeded, "L1", "Lonavala")
    assert wait_minutes(seeded, bay, at(15, 35), 30) == 25
    assert wait_minutes(seeded, bay, at(14, 45), 30) == 0
    bay.status = "charging"
    assert wait_minutes(seeded, bay, at(14, 45), 30) is None


def test_routed_pune_stop_includes_matching_price_and_estimates(client, monkeypatch):
    from app.api.v1 import trips

    monkeypatch.setattr(
        trips,
        "road_options",
        lambda *a, **kw: [trips.RoadRoute(10, [[73.8475, 18.5308], [73.73, 18.59]], 15)],
    )

    def matrix(points):
        n = len(points)
        distances = [[0 if i == j else 6.0 for j in range(n)] for i in range(n)]
        distances[0][-1] = 10
        return distances

    monkeypatch.setattr(trips, "road_matrix", matrix)
    bearer = headers(client)
    client.post(
        "/api/v1/auth/vehicles",
        headers=bearer,
        json={
            **VEHICLE,
            "battery_kwh": 17.3,
            "max_ac_kw": 3.3,
        },
    )
    response = client.post(
        "/api/v1/trips",
        headers=bearer,
        json={
            "origin_lat": 18.5308,
            "origin_lng": 73.8475,
            "destination_lat": 18.59,
            "destination_lng": 73.73,
            "mode": "pune",
            "battery_percent": 60,
            "full_range_km": 150,
            "average_speed_kmh": 35,
        },
    )
    assert response.status_code == 200
    result = response.json()
    assert result["distance_source"] == "OSRM road route"
    assert result["stops"]
    assert all(s["detour_km"] == 2 and s["charging_minutes"] > 0 for s in result["stops"])
