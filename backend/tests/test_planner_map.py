"""What the planner map reads, against a real database."""

import pytest
from helpers import at, book, station

from app.seed.planner import seed_planner


@pytest.fixture
def planner(client, seeded):
    seed_planner(seeded)
    token = client.post(
        "/api/v1/auth/login", json={"email": "arjun@demo", "password": "demo1234"}
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    def get(path: str):
        response = client.get(f"/api/v1/analytics/{path}", headers=headers)
        assert response.status_code == 200, response.text
        return response.json()

    return get


def _site(planner, label):
    return next(s for s in planner("recommendations") if s["label"] == label)


def test_cells_separate_no_demand_from_nothing_to_measure(planner, clock):
    lonavala = _site(planner, "Lonavala")
    assert lonavala["station_ids"] and lonavala["unmet_7d"] == 0
    assert all(p["available"] for p in lonavala["score_parts"] if p["key"] == "unmet")

    khandala = _site(planner, "Khandala approach")
    assert khandala["station_ids"] == []
    assert khandala["utilisation_7d_pct"] is None
    unavailable = {p["key"] for p in khandala["score_parts"] if not p["available"]}
    assert {"unmet", "utilisation", "waiting"} <= unavailable
    assert khandala["window_start"] < khandala["window_end"]


def test_refused_booking_raises_demand_in_the_stations_cell(planner, seeded, clock):
    before = _site(planner, "Lonavala")
    for email in ("rahul@demo", "imran@demo", "sneha@demo"):
        book(seeded, "Lonavala", at(15, 30), email=email)
    seeded.flush()

    # Repeating a refused request for the same slot is still one unmet trip.
    book(seeded, "Lonavala", at(15, 30), email="sneha@demo")
    seeded.flush()
    after = _site(planner, "Lonavala")
    assert after["unmet_7d"] == 1
    assert after["score"] > before["score"]


def test_stations_carry_live_status_and_their_cell(planner, seeded):
    stations = {s["id"]: s for s in planner("stations")}
    lonavala = stations[station(seeded, "Lonavala").id]
    assert [c["code"] for c in lonavala["chargers"]] == ["L1", "L2"]
    assert all(c["status"] for c in lonavala["chargers"])
    assert lonavala["candidate_h3"] == _site(planner, "Lonavala")["h3_index"]
    assert "driver" not in str(lonavala).lower()
