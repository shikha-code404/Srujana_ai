"""Test both transports used by /ws/live."""

import json
import os

import pytest
import redis
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app
from app.services.events import CHANNEL, publish


@pytest.fixture
def broker():
    client = redis.Redis.from_url(os.environ["REDIS_URL"], socket_connect_timeout=1)
    try:
        client.ping()
    except redis.RedisError:
        if os.environ.get("CI"):
            raise
        pytest.skip("Redis is not running")
    return client


def test_live_feed_forwards_only_the_requested_station(broker):
    with TestClient(app).websocket_connect("/ws/live?station_id=5") as ws:
        for station_id in (4, 5):
            broker.publish(
                CHANNEL, json.dumps({"type": "charger_status", "station_id": station_id})
            )

        assert ws.receive_json()["station_id"] == 5


def test_live_feed_works_without_redis(monkeypatch):
    monkeypatch.setattr(get_settings(), "REDIS_URL", None)
    with TestClient(app).websocket_connect("/ws/live?station_id=5") as ws:
        for station_id in (4, 5):
            publish({"type": "charger_status", "station_id": station_id})

        assert ws.receive_json() == {"type": "charger_status", "station_id": 5}
    assert TestClient(app).get("/api/v1/health").json()["redis"] == "disabled"
