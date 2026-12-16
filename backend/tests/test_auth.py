from typing import Annotated

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.deps import require_role
from app.db.session import get_db
from app.models import User
from app.models.enums import Role


def _login(client, email, password="demo1234"):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})


def _bearer(client, email):
    return {"Authorization": f"Bearer {_login(client, email).json()['access_token']}"}


def test_login_and_me(client):
    resp = _login(client, "meera@demo")

    assert resp.status_code == 200
    assert resp.json()["expires_in"] == 3600
    me = client.get("/api/v1/auth/me", headers=_bearer(client, "meera@demo")).json()
    assert (me["email"], me["role"]) == ("meera@demo", "operator")
    assert "password_hash" not in me
    assert me["needs_vehicle"] is False


@pytest.mark.parametrize("identity", [{"username": "Rider_42"}, {"email": "Rider@Example.com"}])
def test_account_first_then_vehicle(client, identity):
    from helpers import at

    login = {**identity, "password": "demo-onboarding-123"}
    account = {**login, "name": " New Driver "}
    assert client.post("/api/v1/auth/register", json=account).status_code == 201
    normalized = {key: value.lower() for key, value in identity.items()}
    duplicate = client.post("/api/v1/auth/register", json={**account, **normalized})
    assert duplicate.status_code == 409
    response = client.post("/api/v1/auth/login", json={**login, **normalized})
    assert response.status_code == 200
    headers = {"Authorization": f"Bearer {response.json()['access_token']}"}
    me = client.get("/api/v1/auth/me", headers=headers).json()
    assert me["name"] == "New Driver"
    assert me["needs_vehicle"] is True
    assert me["email"] == normalized.get("email")
    assert me["username"] == normalized.get("username")
    assert client.get("/api/v1/auth/vehicles", headers=headers).json() == []
    slot = {"station_id": 1, "connector": "CCS2", "slot_start": at(15, 30).isoformat()}
    for suffix in ("", "/quote", "/alternatives"):
        url = f"/api/v1/reservations{suffix}"
        assert client.post(url, headers=headers, json=slot).status_code == 409
    vehicle = {
        "catalogue_id": "ather-450x-35-current",
        "vehicle_class": "2W",
        "brand": "Ather",
        "model": "450X",
        "variant": "3.5 kWh, current India specification",
        "model_year": 2025,
        "full_range_km": 115,
        "battery_kwh": 3.5,
        "connectors": ["LECCS"],
    }
    invalid = {**vehicle, "connectors": ["CCS2"]}
    assert client.post("/api/v1/auth/vehicles", headers=headers, json=invalid).status_code == 422
    assert client.get("/api/v1/auth/me", headers=headers).json()["needs_vehicle"] is True
    saved = client.post("/api/v1/auth/vehicles", headers=headers, json=vehicle)
    assert saved.status_code == 201
    assert saved.json()["odometer_km"] is None
    assert client.get("/api/v1/auth/me", headers=headers).json()["needs_vehicle"] is False


@pytest.mark.parametrize(
    "identity",
    [{}, {"username": "a b"}, {"username": "x"}, {"email": "u@a.co", "username": "abc"}],
)
def test_login_needs_one_valid_identifier(identity):
    from pydantic import ValidationError

    from app.schemas.auth import LoginRequest

    with pytest.raises(ValidationError):
        LoginRequest(**identity, password="password")


@pytest.mark.parametrize(
    ("email", "password"), [("meera@demo", "wrong"), ("nobody@demo", "demo1234")]
)
def test_login_fails(client, email, password):
    assert _login(client, email, password).status_code == 401


def test_me_rejects_missing_and_bad_tokens(client):
    assert client.get("/api/v1/auth/me").status_code == 401
    bad = {"Authorization": "Bearer not-a-token"}
    assert client.get("/api/v1/auth/me", headers=bad).status_code == 401


def test_require_role(client, seeded):
    probe = FastAPI()

    @probe.get("/operators-only")
    def operators_only(user: Annotated[User, Depends(require_role(Role.OPERATOR))]) -> str:
        return user.email

    probe.dependency_overrides[get_db] = lambda: seeded
    probe_client = TestClient(probe)

    allowed = probe_client.get("/operators-only", headers=_bearer(client, "meera@demo"))
    blocked = probe_client.get("/operators-only", headers=_bearer(client, "rahul@demo"))

    assert allowed.status_code == 200
    assert blocked.status_code == 403
    assert probe_client.get("/operators-only").status_code == 401
