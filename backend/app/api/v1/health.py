import logging

import redis
from fastapi import APIRouter
from sqlalchemy import text

from app.core.config import get_settings
from app.db.session import engine

router = APIRouter(tags=["health"])
log = logging.getLogger(__name__)


def check_db() -> tuple[str, str]:
    """Returns (db_status, postgis_version_or_error)."""
    try:
        with engine.connect() as conn:
            version = conn.execute(text("SELECT PostGIS_Version()")).scalar_one()
        return "ok", str(version)
    except Exception as exc:
        log.warning("db health check failed: %s", exc)
        return "error", "error"


def check_redis() -> str:
    try:
        client = redis.Redis.from_url(
            get_settings().REDIS_URL, socket_connect_timeout=2, socket_timeout=2
        )
        return "ok" if client.ping() else "error"
    except Exception as exc:
        log.warning("redis health check failed: %s", exc)
        return "error"


@router.get("/health")
def health() -> dict[str, str]:
    db, postgis = check_db()
    redis_status = check_redis()
    return {
        "status": "ok" if db == "ok" and redis_status == "ok" else "degraded",
        "db": db,
        "postgis": postgis,
        "redis": redis_status,
    }
