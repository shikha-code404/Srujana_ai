from helpers import at, charger, station


def _headers(client, email):
    token = client.post("/api/v1/auth/login", json={"email": email, "password": "demo1234"})
    return {"Authorization": f"Bearer {token.json()['access_token']}"}


def _book(client, email, station_id):
    body = {"station_id": station_id, "connector": "CCS2", "slot_start": at(15, 30).isoformat()}
    return client.post("/api/v1/reservations", json=body, headers=_headers(client, email))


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
