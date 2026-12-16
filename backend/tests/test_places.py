import httpx
from pydantic import SecretStr

from app.api.v1 import places


def test_mumbai_search_excludes_places_outside_corridor():
    results = places.parse_results(
        {
            "results": [
                {"position": {"lat": lat, "lon": lon}, "address": {"freeformAddress": name}}
                for name, lat, lon in [("Mumbai", 19.076, 72.878), ("Outside", 19.25, 73.84)]
            ]
        }
    )
    assert [result.name for result in results] == ["Mumbai"]


def driver_headers(client):
    login = client.post("/api/v1/auth/login", json={"email": "rahul@demo", "password": "demo1234"})
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def test_place_search_accepts_addresses_and_filters_out_of_region_results(client, monkeypatch):
    monkeypatch.setattr(places.get_settings(), "TOMTOM_API_KEY", SecretStr("test-key"))
    monkeypatch.setattr(places.tomtom_quota, "count_call", lambda day: 1)
    address = {
        "position": {"lat": 18.5304, "lon": 73.8407},
        "address": {"freeformAddress": "Senapati Bapat Road, Pune 411016"},
    }
    landmark = {
        "position": {"lat": 18.532, "lon": 73.828},
        "address": {"freeformAddress": "Senapati Bapat Road, Pune 411016"},
        "poi": {"name": "Test Mall"},
    }

    def search(url, params, timeout):
        assert url.endswith("/Senapati%20Bapat%20Road%2C%20Pune.json")
        assert params["countrySet"] == "IN"
        assert params["topLeft"] and params["btmRight"]
        assert "lat" not in params and "lon" not in params
        return httpx.Response(
            200,
            json={
                "results": [
                    address,
                    address,
                    landmark,
                    {**address, "position": {"lat": 19.25, "lon": 73.84}},
                    {"invalid": True},
                ]
            },
            request=httpx.Request("GET", url),
        )

    monkeypatch.setattr(places.httpx, "get", search)
    response = client.post(
        "/api/v1/places/search",
        headers=driver_headers(client),
        json={"query": " Senapati   Bapat Road, Pune  "},
    )
    assert response.status_code == 200
    assert response.json() == [
        {
            "name": "Senapati Bapat Road, Pune 411016",
            "address": "Senapati Bapat Road, Pune 411016",
            "lat": 18.5304,
            "lng": 73.8407,
        },
        {
            "name": "Test Mall",
            "address": "Senapati Bapat Road, Pune 411016",
            "lat": 18.532,
            "lng": 73.828,
        },
    ]


def test_place_search_requires_login_and_handles_missing_provider(client, monkeypatch):
    monkeypatch.setattr(places.get_settings(), "TOMTOM_API_KEY", None)
    body = {"query": "Fergusson College Road"}
    assert client.post("/api/v1/places/search", json=body).status_code == 401
    headers = driver_headers(client)
    assert client.post("/api/v1/places/search", json=body, headers=headers).status_code == 503
    assert (
        client.post("/api/v1/places/search", json={"query": "  "}, headers=headers).status_code
        == 422
    )
