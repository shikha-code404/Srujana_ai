from datetime import UTC, datetime, timedelta
from types import SimpleNamespace as Row

from helpers import at, station
from sqlalchemy.dialects.postgresql import Range

from app.models.enums import ChargerStatus, Connector
from app.services.insights import Proposal, evaluate, replay


def test_twin_capacity():
    plan = Proposal(lat=18.75, lng=73.41, bays=1, connector="CCS2")

    def request(user, start, end, station_id=1, connector=Connector.CCS2):
        return Row(
            user_id=user,
            requested_slot=Range(start, end),
            station_id=station_id,
            connector=connector,
        )

    rows = [
        request(1, 0, 30),
        request(1, 0, 30, 2),
        request(1, 10, 25),
        request(2, 15, 30),
        request(3, 30, 60),
        request(4, 60, 90, 3),
        request(5, 90, 120, 1, Connector.TYPE2),
    ]
    distances = {1: 0, 2: 5000, 3: 5001}
    result = replay(rows, plan, distances)
    assert (result.nearby, result.compatible, result.served, result.remaining) == (6, 5, 2, 5)
    plan.bays = 2
    assert replay(rows, plan, distances).served == 3


def test_reliability():
    now = datetime(2026, 1, 1, tzinfo=UTC)
    bay = Row(id=1, code="A", status=ChargerStatus.AVAILABLE)

    def event(hours, status):
        return Row(at=now - timedelta(hours=hours), status=status)

    assert evaluate(bay, [], [], [], now).uptime is None
    events = [
        event(40, "available"),
        event(6, "faulty"),
        event(4, "occupied"),
        event(3, "faulty"),
        event(1, "available"),
    ]
    report = evaluate(bay, events, [], [], now)
    assert report.uptime == 90 and report.faults == 2 and report.alert
    service = Row(at=now, work="repaired")
    assert not evaluate(bay, events, [], [service], now).alert
    failed = Row(ended_at=now, failure_reason="PowerLoss")
    assert evaluate(bay, [], [failed, failed], [], now).alert


def test_workflow(client, seeded, clock):
    def auth(name):
        result = client.post(
            "/api/v1/auth/login", json={"email": name + "@demo", "password": "demo1234"}
        )
        return {"Authorization": "Bearer " + result.json()["access_token"]}

    site = station(seeded, "Lonavala")
    drivers = [auth(name) for name in ("rahul", "imran", "sneha")]
    for headers in drivers:
        res = client.post(
            "/api/v1/reservations",
            headers=headers,
            json={"station_id": site.id, "connector": "CCS2", "slot_start": at(15, 30).isoformat()},
        )
    feedback = "/api/v1/reservations/unmet/" + str(res.json()["unmet_request_id"]) + "/distance"
    assert client.post(feedback, headers=drivers[0]).status_code == 404
    assert client.post(feedback, headers=drivers[2]).status_code == 200
    path = "/api/v1/analytics/digital-twin"
    plan = dict(lat=18.755, lng=73.41, connector="CCS2", bays=2)
    study = {"first": plan, "second": dict(plan, lat=18.5)}
    assert client.post(path, json=study, headers=drivers[0]).status_code == 403
    data = client.post(path, json=study, headers=auth("arjun")).json()
    assert data["areas"][0]["too_far"] == 1
    assert data["areas"][0]["nearby"] == {"busy": 1}
    assert data["first"]["served"] == 1 and data["second"]["served"] == 0
    operator = auth("meera")

    def log(bay):
        return client.post(
            f"/api/v1/operator/chargers/{bay.id}/maintenance",
            headers=operator,
            json={"work": "Cable replaced"},
        )

    assert log(station(seeded, "Kothrud").chargers[0]).status_code == 403
    assert log(site.chargers[0]).status_code == 200
    result = client.get(f"/api/v1/operator/stations/{site.id}/reliability", headers=operator)
    assert result.json()[0]["history"][0]["work"] == "Cable replaced"
