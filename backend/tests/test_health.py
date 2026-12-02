from fastapi.testclient import TestClient

from app.api.v1 import health as health_module
from app.main import app

client = TestClient(app)


def test_health_ok(monkeypatch):
    monkeypatch.setattr(health_module, "check_db", lambda: ("ok", "3.4 USE_GEOS=1"))
    monkeypatch.setattr(health_module, "check_redis", lambda: "ok")

    resp = client.get("/api/v1/health")

    assert resp.status_code == 200
    assert resp.json() == {"status": "ok", "db": "ok", "postgis": "3.4 USE_GEOS=1", "redis": "ok"}


def test_health_degraded_when_dependency_down(monkeypatch):
    monkeypatch.setattr(health_module, "check_db", lambda: ("error", "error"))
    monkeypatch.setattr(health_module, "check_redis", lambda: "ok")

    body = client.get("/api/v1/health").json()

    assert body["status"] == "degraded"
    assert body["db"] == "error"
