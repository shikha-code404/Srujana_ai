"""The Pune-Mumbai booking story, run against its own throwaway database.

    docker compose exec backend python -m app.demo.scenario

It wipes and rebuilds DEMO_DATABASE_URL (default: <DATABASE_URL database>_demo), drives
the real API with a controlled clock, and exits non-zero if the story goes differently.
All data is sample data.
"""

import json
import os
from datetime import datetime
from pathlib import Path

from sqlalchemy import create_engine, select, text
from sqlalchemy.engine import make_url

BACKEND_DIR = Path(__file__).resolve().parents[2]


def _prepare_database() -> None:
    """Must run before anything imports the application's engine."""
    from app.core.config import get_settings

    base = make_url(get_settings().DATABASE_URL)
    target = os.environ.get("DEMO_DATABASE_URL") or base.set(
        database=f"{base.database}_demo"
    ).render_as_string(hide_password=False)
    url = make_url(target)
    if not url.database.endswith("_demo"):
        raise SystemExit("DEMO_DATABASE_URL must name a database ending in _demo")
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        query = text("SELECT 1 FROM pg_database WHERE datname = :n")
        if not conn.scalar(query, {"n": url.database}):
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin.dispose()
    engine = create_engine(url)
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))
    engine.dispose()
    os.environ["DATABASE_URL"] = target
    os.environ["MIGRATION_DATABASE_URL"] = target
    get_settings.cache_clear()


def main() -> None:
    _prepare_database()

    from alembic.config import Config
    from fastapi.testclient import TestClient

    from alembic import command
    from app.core import clock
    from app.core.security import hash_password
    from app.db.session import SessionLocal
    from app.main import app
    from app.models import Station, User
    from app.models.enums import Role
    from app.seed.data import DEMO_PASSWORD
    from app.seed.planner import seed_planner
    from app.seed.runner import seed

    command.upgrade(Config(str(BACKEND_DIR / "alembic.ini")), "head")
    with SessionLocal.begin() as db:
        seed(db)
        seed_planner(db)
        db.add(
            User(
                name="Kavya",
                email="kavya@demo",
                role=Role.DRIVER,
                password_hash=hash_password(DEMO_PASSWORD),
            )
        )
        lonavala = db.scalar(select(Station.id).where(Station.short_name == "Lonavala"))

    def at(hour: int, minute: int) -> datetime:
        return datetime(2027, 1, 15, hour, minute, tzinfo=clock.IST)

    def set_time(hour: int, minute: int) -> None:
        clock.set_provider(lambda: at(hour, minute))
        print(f"\n=== Simulated time {at(hour, minute):%I:%M %p} IST ===")

    client = TestClient(app)

    def call(who: str, path: str, body: dict | None = None):
        login = client.post(
            "/api/v1/auth/login", json={"email": f"{who}@demo", "password": DEMO_PASSWORD}
        )
        headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
        method = "GET" if body is None else "POST"
        response = client.request(method, f"/api/v1{path}", json=body, headers=headers)
        data = response.json()
        if method == "POST":
            shown = json.loads(json.dumps(data))
            if shown.get("reservation"):
                shown["reservation"]["qr_token"] = "<hidden>"
            print(f"\n> {who}: POST /api/v1{path} {json.dumps(body)}")
            print(f"< {response.status_code} {json.dumps(shown, indent=2)}")
        if not response.is_success:
            raise SystemExit(f"Scenario failed: {method} {path} returned {response.status_code}")
        return data

    def expect(condition: bool, what: str) -> None:
        if not condition:
            raise SystemExit(f"Scenario failed: expected {what}")
        print(f"OK: {what}")

    def slot(hour: int, minute: int) -> dict:
        return {
            "station_id": lonavala,
            "connector": "CCS2",
            "slot_start": at(hour, minute).isoformat(),
        }

    set_time(14, 0)
    station_endpoint = f"/operator/stations/{lonavala}"
    baseline = call("arjun", "/analytics/recommendations")
    expect(baseline[0]["label"] == "Talegaon", "Talegaon leads the baseline ranking")
    print("Setup: another driver (Kavya) already holds one of Lonavala's two chargers at 3:30.")
    call("kavya", "/reservations", slot(15, 30))
    rahul = call("rahul", "/reservations", slot(15, 30))
    expect(not rahul["unmet"], "Rahul books Lonavala 3:30-4:00 PM")

    queue = f"{station_endpoint}/walk-in-arrivals"
    set_time(14, 35)
    arrival = call("meera", queue, {"energy_kwh": 20, "connector": "CCS2"})
    set_time(14, 45)
    walk_in = call("meera", f"{queue}/{arrival['id']}/start", {})
    expect(walk_in["accepted"], "the 20 kWh walk-in is accepted")
    expect(walk_in["predicted_minutes"] == 22, "it is predicted to end at 3:07 PM")
    retry = call("meera", f"{queue}/{arrival['id']}/start", {})
    expect(retry["session_id"] == walk_in["session_id"], "repeating start reuses the session")

    for who, minute in (("sneha", 30), ("imran", 45)):
        outcome = call(who, "/reservations", slot(15, minute))
        expect(outcome["unmet"], f"{who.title()} cannot book 3:{minute} PM")
        expect(
            outcome["alternative"]["station_name"] == "Khalapur rest stop",
            f"{who.title()} is offered Khalapur",
        )

    board = call("meera", f"{station_endpoint}/dashboard")
    expect(
        board["kpis"]["mean_walk_in_wait_minutes"] == 10,
        "the operator sees a measured 10-minute wait",
    )
    expect(
        board["expansion"]["suggested"],
        "two failed bookings and a full peak trigger an expansion alert",
    )
    ranked = call("arjun", "/analytics/recommendations")
    expect(ranked[0]["label"] == "Lonavala", "Lonavala moves to the top of the planner ranking")
    expect(
        ranked[0]["unmet_7d"] == 2 and ranked[0]["mean_walk_in_wait_minutes"] == 10,
        "the planner sees both unmet CCS2 requests and the measured wait",
    )

    clock.reset()
    print("\nScenario passed.")


if __name__ == "__main__":
    main()
