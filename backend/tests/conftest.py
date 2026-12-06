"""Database tests run against a real Postgres + PostGIS database.

Point TEST_DATABASE_URL at it. The database name must end in "_test" because the tests
wipe it. It is created if missing.
"""

import os
from pathlib import Path

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

TEST_DATABASE_URL = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://evconnect:evconnect@localhost:5432/evconnect_test"
)
# Set before the app is imported. Overrides DATABASE_URL so tests never touch dev data.
os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["MIGRATION_DATABASE_URL"] = TEST_DATABASE_URL
os.environ.setdefault("REDIS_URL", "redis://localhost:6379/0")
os.environ.setdefault("JWT_SECRET", "test-only-secret-not-used-anywhere-else")
os.environ["SCHEDULER_ENABLED"] = "false"
os.environ["SIM_TOKEN"] = "test-only-sim-token"
os.environ["ENV"] = "dev"
os.environ["RAZORPAY_KEY_ID"] = ""  # tests always use the mock provider
os.environ["RAZORPAY_KEY_SECRET"] = ""
os.environ["TOMTOM_API_KEY"] = ""  # never call TomTom from tests

BACKEND_DIR = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="session")
def engine():
    from alembic.config import Config

    from alembic import command

    url = make_url(TEST_DATABASE_URL)
    assert url.database and url.database.endswith("_test"), "refusing to wipe a non-test database"

    admin = create_engine(
        url.set(database="postgres"),
        isolation_level="AUTOCOMMIT",
        connect_args={"connect_timeout": 3},
    )
    with admin.connect() as conn:
        exists = conn.scalar(
            text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": url.database}
        )
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin.dispose()

    test_engine = create_engine(url)
    with test_engine.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE"))
        conn.execute(text("CREATE SCHEMA public"))
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    command.upgrade(config, "head")
    yield test_engine
    test_engine.dispose()


@pytest.fixture
def db(engine):
    """A session whose changes are rolled back after the test."""
    from sqlalchemy.orm import Session

    with engine.connect() as connection:
        transaction = connection.begin()
        with Session(
            bind=connection,
            join_transaction_mode="create_savepoint",
            autoflush=False,  # same settings as the application's SessionLocal
            expire_on_commit=False,
        ) as session:
            yield session
        transaction.rollback()


@pytest.fixture
def seeded(db):
    from app.seed.runner import seed

    seed(db)
    return db


@pytest.fixture
def client(seeded):
    from fastapi.testclient import TestClient

    from app.db.session import get_db
    from app.main import app

    app.dependency_overrides[get_db] = lambda: seeded
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def published(monkeypatch):
    """Captures live events instead of needing Redis."""
    from app.services import events

    messages: list[dict] = []
    monkeypatch.setattr(events, "publish", messages.append)
    return messages


@pytest.fixture
def clock():
    """A settable clock, starting at 2:00 PM IST."""
    from helpers import FakeClock

    from app.core import clock as app_clock

    fake = FakeClock()
    app_clock.set_provider(fake)
    yield fake
    app_clock.reset()


@pytest.fixture
def live_db(engine):
    """Really committed sample data, for tests that need several connections."""
    from sqlalchemy import text

    from app.db.base import Base
    from app.db.session import SessionLocal
    from app.seed.runner import seed

    with SessionLocal.begin() as session:
        seed(session)
    yield SessionLocal
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
