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


def test_operator_history(client, seeded, clock):
    from app.seed.operator_history import populate

    count, missed = populate(seeded, clock())
    assert count > 100 and missed > 0
    assert populate(seeded, clock()) == (0, 0)
    site = station(seeded, "Lonavala")
    board = client.get(
        f"/api/v1/operator/stations/{site.id}/dashboard", headers=_headers(client, "meera@demo")
    ).json()
    assert len(board["history"]) == 14 and board["outlook"]
    assert all(day["completed_sessions"] for day in board["history"])
    assert sum(day["unmet_requests"] for day in board["history"]) == missed
    assert (
        sum(bay["sessions"] for bay in board["bay_usage"]) == board["simulated_sessions"] == count
    )
    assert len(board["occupancy_by_hour"]) == 24
    assert 0 < max(board["occupancy_by_hour"]) <= 100


def test_split_occupancy(seeded, clock):
    from datetime import timedelta

    from app.models import ChargingSession
    from app.services.dashboard import day_bounds, station_trends

    bay = station(seeded, "Lonavala").chargers[0]
    start = day_bounds(clock())[0] - timedelta(days=13)
    seeded.add(
        ChargingSession(
            charger_id=bay.id, started_at=at(8, 45), ended_at=at(9, 30), is_walk_in=True
        )
    )
    seeded.flush()
    _, _, usage, rates, simulated = station_trends(seeded, [bay.id], start, clock(), [])
    assert usage[0].minutes == 45 and not simulated
    assert rates[8:10] == [1.79, 3.57]


def test_rules_endpoint(client, clock):
    body = client.get("/api/v1/rules").json()

    assert (body["min_lead_minutes"], body["max_lead_minutes"], body["deposit_amount"]) == (
        15,
        120,
        75,
    )
    assert body["now"].startswith("2027-01-15T08:30:00")
