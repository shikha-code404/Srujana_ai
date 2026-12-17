"""Traffic-aware routes from TomTom Orbis Routing v2, with a cache and daily quota."""

import json
import logging
import threading
import time
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from math import isfinite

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
    no_traffic_minutes: float | None
    delay_minutes: float | None
    geometry: list[list[float]]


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


def cache_key(origin, destination, depart_at: datetime | None) -> str:
    bucket = int((depart_at or datetime.now(UTC)).timestamp()) // BUCKET_SECONDS
    # Route geometry needs a tighter match than a scalar ETA near parallel streets.
    points = [f"{v:.5f}" for v in (*origin, *destination)]
    return ":".join(["routes", *points, "scheduled" if depart_at else "now", str(bucket)])


def parse(route: dict) -> LiveEta:
    summary = route["summary"]
    meters = float(summary["lengthInMeters"])
    seconds = float(summary["travelTimeInSeconds"])
    geometry = [
        [float(point["longitude"]), float(point["latitude"])]
        for leg in route["legs"]
        for point in leg["points"]
    ]
    raw_delay = summary.get("trafficDelayInSeconds")
    delay = float(raw_delay) if raw_delay is not None else None
    if not (isfinite(meters) and meters > 0 and isfinite(seconds) and seconds > 0):
        raise ValueError("Invalid route summary")
    if len(geometry) < 2 or any(not (-180 <= x <= 180 and -90 <= y <= 90) for x, y in geometry):
        raise ValueError("Invalid route geometry")
    if delay is not None and not (0 <= delay <= seconds):
        delay = None
    return LiveEta(
        distance_km=meters / 1000,
        travel_minutes=seconds / 60,
        no_traffic_minutes=(seconds - delay) / 60 if delay is not None else None,
        delay_minutes=delay / 60 if delay is not None else None,
        geometry=geometry,
    )


def live_routes(origin, destination, depart_at: datetime | None) -> list[LiveEta]:
    """Return up to three routes with their own geometry and traffic timings."""
    settings = get_settings()
    if settings.TOMTOM_API_KEY is None or not settings.TOMTOM_API_KEY.get_secret_value():
        return []
    key = cache_key(origin, destination, depart_at)
    try:
        cached = store.get(key)
    except Exception:
        cached = None
    if cached is not None:
        log.info("tomtom route purpose=trip cache=hit")
        return [LiveEta(**route) for route in cached["routes"]]
    try:
        calls = store.count_call(datetime.now(UTC).date().isoformat())
    except Exception:
        calls = 0
    if calls > settings.TOMTOM_DAILY_SOFT_LIMIT:
        log.warning("tomtom route purpose=trip cache=miss skipped=daily_soft_limit")
        return []
    points = ":".join(f"{lat},{lng}" for lat, lng in (origin, destination))
    try:
        response = httpx.get(
            URL.format(points=points),
            params={
                "key": settings.TOMTOM_API_KEY.get_secret_value(),
                "apiVersion": 2,
                "traffic": "live",
                "departAt": depart_at.isoformat(timespec="seconds") if depart_at else "now",
                "maxAlternatives": 2,
                "routeRepresentation": "polyline",
            },
            timeout=8,
        )
        response.raise_for_status()
        routes = []
        for route in response.json()["routes"][:3]:
            try:
                routes.append(parse(route))
            except (ValueError, KeyError, TypeError):
                log.warning("tomtom route purpose=trip ignored=incomplete_route")
        if not routes:
            raise ValueError("No usable routes")
    except httpx.HTTPStatusError as error:
        log.warning("tomtom route purpose=trip cache=miss status=%s", error.response.status_code)
        return []
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError) as error:
        log.warning("tomtom route purpose=trip cache=miss error=%s", type(error).__name__)
        return []
    log.info("tomtom route purpose=trip cache=miss status=200")
    try:
        store.put(key, {"routes": [asdict(route) for route in routes]})
    except Exception:
        pass
    return routes
