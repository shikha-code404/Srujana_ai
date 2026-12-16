"""Checks that need no database."""

import jwt
import pytest

from app.core.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.seed import data


def test_password_hashing():
    hashed = hash_password("demo1234")

    assert hashed != "demo1234"
    assert verify_password("demo1234", hashed)
    assert not verify_password("demo12345", hashed)


def test_token_round_trip_and_tampering():
    token = create_access_token(7, "driver")

    claims = decode_access_token(token)
    assert (claims["sub"], claims["role"]) == ("7", "driver")
    assert claims["exp"] - claims["iat"] == 3600
    header, payload, signature = token.split(".")
    flipped = ("A" if signature[0] != "A" else "B") + signature[1:]
    with pytest.raises(jwt.InvalidTokenError):
        decode_access_token(f"{header}.{payload}.{flipped}")


def test_sample_data_shape():
    assert [s["corridor_km"] for s in data.CORRIDOR_STATIONS] == [0, 18, 35, 65, 90, 120]
    assert 15 <= len(data.CITY_STATIONS) <= 20
    assert len(data.PILOT_CITY_STATIONS) == 12
    stations = (
        data.CORRIDOR_STATIONS
        + data.CITY_STATIONS
        + data.PILOT_CORRIDOR_STATIONS
        + data.PILOT_CITY_STATIONS
    )
    assert len({s["name"] for s in stations}) == len(stations)
    ocpp_ids = [(s["key"], c[0]) for s in stations for c in s["chargers"]]
    assert len(set(ocpp_ids)) == len(ocpp_ids)


@pytest.mark.parametrize(("kwh", "kw", "minutes"), [(20, 60, 22), (20, 30, 44), (10, 22, 30)])
def test_predicted_walk_in_minutes(kwh, kw, minutes):
    from app.services.walkin import predicted_minutes

    assert predicted_minutes(kwh, kw) == minutes


@pytest.mark.parametrize(
    "raw",
    [
        "http://localhost:3000,http://example.test",
        '["http://localhost:3000", "http://example.test"]',
    ],
)
def test_cors_origins_from_the_environment(monkeypatch, raw):
    from app.core.config import Settings

    monkeypatch.setenv("CORS_ORIGINS", raw)

    origins = Settings(_env_file=None).CORS_ORIGINS
    assert origins == ["http://localhost:3000", "http://example.test"]
