from helpers import at, book, station

from app.models.enums import Connector
from app.services import walkin


def _headers(client, email):
    token = client.post("/api/v1/auth/login", json={"email": email, "password": "demo1234"})
    return {"Authorization": f"Bearer {token.json()['access_token']}"}


def test_operator_sees_only_own_stations(client, seeded):
    listed = client.get("/api/v1/operator/stations", headers=_headers(client, "meera@demo")).json()

    assert [s["short_name"] for s in listed] == ["Lonavala"]
    pune = _headers(client, "pune-operator@demo")
    assert [
        s["short_name"] for s in client.get("/api/v1/operator/stations", headers=pune).json()
    ] == ["Pune"]
    other = station(seeded, "Pune").id  # Same charging network, different station.
    own_url = f"/api/v1/operator/stations/{listed[0]['id']}/dashboard"
    assert client.get(own_url, headers=pune).status_code == 403
    url = f"/api/v1/operator/stations/{other}/dashboard"
    assert client.get(url, headers=_headers(client, "meera@demo")).status_code == 403
    assert client.get(url, headers=_headers(client, "rahul@demo")).status_code == 403


def test_dashboard_for_the_demo_story(client, seeded, clock):
    lonavala = station(seeded, "Lonavala")
    book(seeded, "Lonavala", at(15, 30))
    book(seeded, "Lonavala", at(15, 30), "imran@demo")
    book(seeded, "Lonavala", at(15, 30), "sneha@demo")  # unmet
    book(seeded, "Lonavala", at(15, 45), "sneha@demo")  # unmet
    clock.set(14, 45)
    walkin.start_at_station(seeded, lonavala, Connector.CCS2, 20)
    seeded.flush()
    clock.set(15, 0)

    url = f"/api/v1/operator/stations/{lonavala.id}/dashboard"
    board = client.get(url, headers=_headers(client, "meera@demo")).json()

    assert board["kpis"]["unmet_7d"] == 2
    assert board["kpis"]["peak_occupancy_pct"] == 100
    assert board["expansion"]["suggested"] is True
    assert board["kpis"]["utilisation_pct"] > 0
    assert len(board["hourly"]) == 24
    assert [c["code"] for c in board["chargers"]] == ["L1", "L2"]
    drivers = sorted(r["driver_name"] for c in board["chargers"] for r in c["reservations"])
    assert drivers == ["Imran", "Rahul"]
    assert board["chargers"][0]["sessions"][0]["walk_in"] is True
    assert board["unmet"] == [{"connector": "CCS2", "reason": "all_full", "requests": 2}]
    assert board["unmet_by_hour"][15] == {"hour": 15, "requests": 2}
    assert board["hourly"][15]["scheduled_pct"] > 0
    assert "Kamshet" not in str(board)


def test_rules_endpoint(client, clock):
    body = client.get("/api/v1/rules").json()

    assert (body["min_lead_minutes"], body["max_lead_minutes"], body["deposit_amount"]) == (
        15,
        120,
        100,
    )
    assert body["now"].startswith("2027-01-15T08:30:00")
