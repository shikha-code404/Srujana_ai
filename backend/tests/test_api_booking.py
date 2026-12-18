import pytest
from helpers import at, charger, station
from sqlalchemy import select

from app.models import Charger, ChargingSession
from app.services import sessions


def _headers(client, email):
    token = client.post("/api/v1/auth/login", json={"email": email, "password": "demo1234"})
    return {"Authorization": f"Bearer {token.json()['access_token']}"}


def _book(client, email, station_id):
    body = {"station_id": station_id, "connector": "CCS2", "slot_start": at(15, 30).isoformat()}
    return client.post("/api/v1/reservations", json=body, headers=_headers(client, email))


@pytest.mark.parametrize(
    "energy, total, applied, returned, due",
    [(20, 440, 75, 0, 365), (2, 44, 44, 31, 0), (0, 0, 0, 75, 0)],
)
def test_final_bill(client, seeded, clock, energy, total, applied, returned, due):
    site = station(seeded, "Lonavala")
    owner = _headers(client, "rahul@demo")
    booking = _book(client, "rahul@demo", site.id).json()["reservation"]
    assert booking["deposit_amount"] == 75 and booking["bill"] is None
    clock.set(15, 30)
    url = f"/api/v1/reservations/{booking['id']}/check-in"
    response = client.post(url, headers=owner, json={"qr_token": booking["qr_token"]})
    assert response.status_code == 200, response.text
    session = seeded.scalar(
        select(ChargingSession).where(ChargingSession.reservation_id == booking["id"])
    )
    sessions.close(seeded, session, at(15, 52), energy)
    sessions.close(seeded, session, at(15, 53), 999)
    seeded.flush()
    result = client.get("/api/v1/reservations/me", headers=owner).json()[0]
    assert result["bill"] == dict(
        energy_kwh=energy,
        total=total,
        deposit_applied=applied,
        deposit_returned=returned,
        balance_due=due,
    )
    assert session.revenue == total
    sessions.reconcile_final_meter(seeded, seeded.get(Charger, session.charger_id), session, 1)
    seeded.flush()
    revised = client.get("/api/v1/reservations/me", headers=owner).json()[0]["bill"]
    assert (
        revised["total"],
        revised["deposit_applied"],
        revised["deposit_returned"],
        revised["balance_due"],
    ) == (22, 22, 53, 0)


@pytest.mark.parametrize(
    "target, minutes",
    [({"duration_minutes": 17}, 17), ({"current_soc": 20, "target_soc": 80}, None)],
)
def test_walkin_activity(client, seeded, clock, target, minutes):
    site = station(seeded, "Lonavala")
    base = f"/api/v1/operator/stations/{site.id}"
    headers = _headers(client, "meera@demo")
    url = base + "/walk-in-arrivals"
    data = {"vehicle_id": "tata-nexon-mr-30", "connector": "CCS2", **target}
    for invalid in (
        {"vehicle_id": "absent"},
        {"current_soc": 90, "target_soc": 10},
        {"connector": "LECCS"},
    ):
        assert client.post(url, headers=headers, json={**data, **invalid}).status_code == 422
    arrival = client.post(url, headers=headers, json=data).json()
    assert arrival["energy_kwh"] == (None if minutes else 18)
    start = client.post(f"{url}/{arrival['id']}/start", headers=headers).json()
    assert start["accepted"]
    if minutes:
        assert start["predicted_minutes"] == minutes
    session = seeded.get(ChargingSession, start["session_id"])
    sessions.close(seeded, session, at(14, 12), 8)
    seeded.flush()
    item = client.get(base + "/dashboard", headers=headers).json()["walk_in_activity"][0]
    assert "Nexon" in item["vehicle_model"] and item["ended_at"]
    assert item["amount"] == 176 and item["delivered_kwh"] == 8


def test_booking_endpoints(client, seeded, clock):
    lonavala = station(seeded, "Lonavala").id
    first = _book(client, "rahul@demo", lonavala)
    _book(client, "imran@demo", lonavala)
    third = _book(client, "sneha@demo", lonavala)

    assert (first.status_code, first.json()["unmet"]) == (201, False)
    assert first.json()["reservation"]["deposit_status"] == "held"
    assert (third.status_code, third.json()["unmet"]) == (200, True)
    assert third.json()["alternative"]["station_name"] == "Kamshet Food Plaza"

    rahul = _headers(client, "rahul@demo")
    reservation_id = first.json()["reservation"]["id"]
    mine = client.get("/api/v1/reservations/me", headers=rahul).json()
    assert [r["id"] for r in mine] == [reservation_id]
    other = client.post(
        f"/api/v1/reservations/{reservation_id}/cancel", headers=_headers(client, "sneha@demo")
    )
    assert other.status_code == 404
    cancelled = client.post(f"/api/v1/reservations/{reservation_id}/cancel", headers=rahul)
    assert cancelled.json()["deposit_status"] == "refunded"


def test_roles_and_operator_ownership(client, seeded, clock):
    own = station(seeded, "Lonavala").id
    other = station(seeded, "Kothrud").id
    meera = _headers(client, "meera@demo")
    walk_in = {"energy_kwh": 20, "connector": "CCS2"}

    def post(station_id, headers):
        url = f"/api/v1/operator/stations/{station_id}/walk-ins"
        return client.post(url, json=walk_in, headers=headers)

    assert post(own, meera).json()["accepted"] is True
    assert post(other, meera).status_code == 403
    assert post(own, _headers(client, "rahul@demo")).status_code == 403
    assert _book(client, "meera@demo", own).status_code == 403
    foreign = charger(seeded, "C1", "Kothrud").id
    assert (
        client.post(f"/api/v1/operator/chargers/{foreign}/fault", headers=meera).status_code == 403
    )
    mine = charger(seeded, "L2", "Lonavala").id
    faulted = client.post(f"/api/v1/operator/chargers/{mine}/fault", headers=meera)
    assert faulted.json()["status"] == "faulty"
    repaired = client.post(f"/api/v1/operator/chargers/{mine}/repair", headers=meera)
    assert repaired.json()["status"] == "available"


def test_simulator_charger_list_needs_the_token(client):
    assert client.get("/api/v1/ocpp/chargers").status_code == 401
    listed = client.get("/api/v1/ocpp/chargers", headers={"X-Sim-Token": "test-only-sim-token"})
    assert len(listed.json()) >= 40


def test_queue_rechecks_advance_bookings_and_keeps_waiting_driver(client, seeded, clock):
    station_id = station(seeded, "Lonavala").id
    headers = _headers(client, "meera@demo")
    url = f"/api/v1/operator/stations/{station_id}"
    queue = url + "/walk-in-arrivals"
    request = {"connector": "CCS2", "energy_kwh": 20}
    arrival = client.post(queue, json=request, headers=headers).json()
    start = f"{queue}/{arrival['id']}/start"
    first = _book(client, "rahul@demo", station_id).json()["reservation"]
    _book(client, "imran@demo", station_id)
    clock.set(15, 4)
    blocked = client.post(start, headers=headers).json()
    assert not blocked["accepted"] and len(blocked["rejected"]) == 2
    board = client.get(url + "/dashboard", headers=headers).json()
    assert [a["id"] for a in board["walk_in_arrivals"]] == [arrival["id"]]
    assert all(c["next_reservation_at"] for c in board["chargers"])
    assert not any(c["sessions"] for c in board["chargers"])
    client.post(
        f"/api/v1/reservations/{first['id']}/cancel", headers=_headers(client, "rahul@demo")
    )
    accepted = client.post(start, headers=headers).json()
    assert accepted["accepted"] and accepted["charger_id"] == first["charger_id"]
    assert client.post(start, headers=headers).json()["session_id"] == accepted["session_id"]
    assert not client.get(url + "/dashboard", headers=headers).json()["walk_in_arrivals"]
