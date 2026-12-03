CORRIDOR = ["Pune", "Hinjewadi", "Talegaon", "Lonavala", "Khalapur", "Panvel"]


def _corridor(client, **params):
    return client.get("/api/v1/stations", params={"corridor": "pune-mumbai", **params}).json()


def test_near_returns_stations_sorted_by_distance(client):
    resp = client.get("/api/v1/stations", params={"near": "18.5308,73.8475"})

    assert resp.status_code == 200
    distances = [s["distance_km"] for s in resp.json()]
    assert distances == sorted(distances)
    assert resp.json()[0]["short_name"] == "Pune"
    assert distances[0] < 0.05


def test_near_respects_radius(client):
    resp = client.get("/api/v1/stations", params={"near": "18.7546,73.4062", "radius_km": 5})

    assert [s["short_name"] for s in resp.json()] == ["Lonavala"]


def test_corridor_returns_six_stations_in_km_order(client):
    stations = _corridor(client)

    assert [s["short_name"] for s in stations] == CORRIDOR
    assert [s["corridor_km"] for s in stations] == [0, 18, 35, 65, 90, 120]


def test_connector_filter_limits_stations_and_counts(client):
    counts = {
        s["short_name"]: s["free_charger_count"] for s in _corridor(client, connector="Type 2")
    }

    assert counts == {"Pune": 2, "Hinjewadi": 1, "Talegaon": 1, "Panvel": 1}


def test_power_and_connector_filters_apply_to_the_same_chargers(client):
    counts = {
        s["short_name"]: s["charger_count"]
        for s in _corridor(client, min_power_kw=50, connector="CCS2")
    }
    assert counts == {"Pune": 2, "Hinjewadi": 2, "Lonavala": 2, "Khalapur": 1, "Panvel": 2}
    assert _corridor(client, min_power_kw=50, connector="Type 2") == []


def test_station_detail_and_charger(client):
    lonavala = next(s for s in _corridor(client) if s["short_name"] == "Lonavala")

    chargers = client.get(f"/api/v1/stations/{lonavala['id']}").json()["chargers"]
    summary = [(c["code"], c["charger_type"], c["power_kw"], c["connector"]) for c in chargers]
    assert summary == [("L1", "DC", 60, "CCS2"), ("L2", "DC", 60, "CCS2")]

    charger = client.get(f"/api/v1/chargers/{chargers[0]['id']}").json()
    assert charger["status"] == "available"
    assert "ocpp_id" not in charger


def test_unknown_ids_and_bad_params(client):
    assert client.get("/api/v1/stations/999999").status_code == 404
    assert client.get("/api/v1/chargers/999999").status_code == 404
    for params in ({"near": "abc"}, {"near": "nan,73"}, {"near": "91,73"}, {"radius_km": 5}):
        assert client.get("/api/v1/stations", params=params).status_code == 422, params


def test_seed_is_idempotent(seeded):
    from app.seed.runner import seed

    assert set(seed(seeded).values()) == {0}
