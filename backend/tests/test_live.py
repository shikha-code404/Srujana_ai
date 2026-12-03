"""/ws/live against a real Redis; skipped where there is none (CI always has one)."""

import json
import os

import pytest
import redis
from fastapi.testclient import TestClient

from app.main import app
from app.services.events import CHANNEL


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
