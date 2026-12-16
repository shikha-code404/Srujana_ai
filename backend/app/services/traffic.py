"""Live-traffic travel times from TomTom Orbis Routing v2, protected by a cache and a daily quota.

Any failure returns None so the planner falls back to the driver's average speed.
"""

import json
import logging
import threading
import time
from dataclasses import asdict, dataclass
from datetime import UTC, datetime

import httpx

from app.core.config import get_settings

log = logging.getLogger(__name__)

URL = "https://api.tomtom.com/maps/orbis/routing/calculateRoute/{points}/json"
CACHE_SECONDS = 300
BUCKET_SECONDS = 300


@dataclass(frozen=True)
class LiveEta:
    distance_km: float
    travel_minutes: float
    no_traffic_minutes: float
    delay_minutes: float

    @property
    def speed_kmh(self) -> float:
        return self.distance_km / (self.travel_minutes / 60)


class _Store:
    """In-process TTL cache and daily counter; Redis replaces both when REDIS_URL is set."""

    def __init__(self):
        self._lock = threading.Lock()
        self._cache: dict[str, tuple[float, dict]] = {}
        self._calls: dict[str, int] = {}

    def _redis(self):
        url = get_settings().REDIS_URL
        if not url:
            return None
        try:
            import redis

            client = redis.Redis.from_url(url, socket_timeout=1)
            client.ping()
            return client
        except Exception:
            return None

    def get(self, key: str) -> dict | None:
        if (r := self._redis()) is not None:
            raw = r.get(f"tomtom:eta:{key}")
            return json.loads(raw) if raw else None
        with self._lock:
            hit = self._cache.get(key)
            return hit[1] if hit and hit[0] > time.monotonic() else None

    def put(self, key: str, value: dict) -> None:
        if (r := self._redis()) is not None:
            r.setex(f"tomtom:eta:{key}", CACHE_SECONDS, json.dumps(value))
            return
        with self._lock:
            now = time.monotonic()
            self._cache = {k: v for k, v in self._cache.items() if v[0] > now}
            self._cache[key] = (now + CACHE_SECONDS, value)

    def count_call(self, day: str) -> int:
        if (r := self._redis()) is not None:
            key = f"tomtom:calls:{day}"
            calls = r.incr(key)
            r.expire(key, 2 * 86400)
            return int(calls)
        with self._lock:
            self._calls = {day: self._calls.get(day, 0) + 1}
            return self._calls[day]

    def reset(self) -> None:
        with self._lock:
            self._cache.clear()
            self._calls.clear()


store = _Store()


def cache_key(origin, destination, depart_at: datetime) -> str:
    bucket = int(depart_at.timestamp()) // BUCKET_SECONDS
    points = [f"{round(v, 3):.3f}" for v in (*origin, *destination)]
    return ":".join([*points, str(bucket)])


def parse(payload: dict) -> LiveEta:
    summary = payload["routes"][0]["summary"]
    meters = float(summary["lengthInMeters"])
    seconds = float(summary["travelTimeInSeconds"])
    delay = max(0.0, float(summary.get("trafficDelayInSeconds", 0)))
    if meters <= 0 or seconds <= 0:
        raise ValueError("Empty route")
    return LiveEta(
        distance_km=meters / 1000,
        travel_minutes=seconds / 60,
        no_traffic_minutes=max(0.0, seconds - delay) / 60,
        delay_minutes=delay / 60,
    )


def live_eta(origin, destination, depart_at: datetime, purpose: str = "trip") -> LiveEta | None:
    """Travel time with live traffic, or None when TomTom is unavailable or not configured."""
    settings = get_settings()
    if settings.TOMTOM_API_KEY is None or not settings.TOMTOM_API_KEY.get_secret_value():
        return None
    key = cache_key(origin, destination, depart_at)
    try:
        cached = store.get(key)
    except Exception:
        cached = None
    if cached is not None:
        log.info("tomtom route purpose=%s cache=hit", purpose)
        return LiveEta(**cached)
    try:
        calls = store.count_call(datetime.now(UTC).date().isoformat())
    except Exception:
        calls = 0
    if calls > settings.TOMTOM_DAILY_SOFT_LIMIT:
        log.warning("tomtom route purpose=%s cache=miss skipped=daily_soft_limit", purpose)
        return None
    points = ":".join(f"{lat},{lng}" for lat, lng in (origin, destination))
    try:
        response = httpx.get(
            URL.format(points=points),
            params={
                "key": settings.TOMTOM_API_KEY.get_secret_value(),
                "apiVersion": 2,
                "traffic": "live",
                "departAt": depart_at.isoformat(timespec="seconds"),
            },
            timeout=8,
        )
        response.raise_for_status()
        eta = parse(response.json())
    except httpx.HTTPStatusError as error:
        log.warning(
            "tomtom route purpose=%s cache=miss status=%s", purpose, error.response.status_code
        )
        return None
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as error:
        log.warning("tomtom route purpose=%s cache=miss error=%s", purpose, type(error).__name__)
        return None
    log.info("tomtom route purpose=%s cache=miss status=200", purpose)
    try:
        store.put(key, asdict(eta))
    except Exception:
        pass
    return eta
