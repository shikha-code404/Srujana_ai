"""Side effects that must only happen once the database change is committed.

Services queue live events and charger commands on the session; whoever owns the
transaction calls `commit(db)`, which commits and then sends them. A rollback simply
drops the session and the queue with it.

Events carry no driver names, user ids or QR tokens: /ws/live is unauthenticated.
"""

import json
import logging
from functools import lru_cache

import redis
from sqlalchemy.orm import Session

from app.core import clock
from app.core.config import get_settings
from app.ocpp.registry import registry

log = logging.getLogger(__name__)

CHANNEL = "evconnect:live"
_EVENTS = "evconnect_events"
_COMMANDS = "evconnect_commands"


@lru_cache
def _redis() -> redis.Redis:
    return redis.Redis.from_url(
        get_settings().REDIS_URL, socket_connect_timeout=1, socket_timeout=1
    )


def publish(message: dict) -> None:
    """Best effort: a Redis outage must not undo or block a booking."""
    try:
        _redis().publish(CHANNEL, json.dumps(message))
    except redis.RedisError as exc:
        log.warning("could not publish %s event: %s", message.get("type"), exc)


def queue_event(db: Session, type_: str, station_id: int, **data) -> None:
    message = {"type": type_, "station_id": station_id, "at": clock.now().isoformat(), **data}
    db.info.setdefault(_EVENTS, []).append(message)


def queue_remote_start(db: Session, ocpp_id: str, id_tag: str) -> None:
    db.info.setdefault(_COMMANDS, []).append(("start", ocpp_id, id_tag))


def queue_remote_stop(db: Session, ocpp_id: str, transaction_id: int) -> None:
    db.info.setdefault(_COMMANDS, []).append(("stop", ocpp_id, transaction_id))


def commit(db: Session) -> None:
    db.commit()
    for message in db.info.pop(_EVENTS, []):
        publish(message)
    for kind, ocpp_id, value in db.info.pop(_COMMANDS, []):
        if kind == "start":
            registry.remote_start(ocpp_id, value)
        else:
            registry.remote_stop(ocpp_id, value)
