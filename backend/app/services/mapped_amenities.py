"""A dated OpenStreetMap extract around the pilot station coordinates."""

import json
from functools import lru_cache
from pathlib import Path


@lru_cache
def snapshot() -> dict:
    path = Path(__file__).resolve().parents[1] / "data" / "station_amenities.json"
    return json.loads(path.read_text(encoding="utf-8"))


def mapped_amenities(name: str, lat: float, lng: float) -> tuple[list[dict], str | None]:
    data = snapshot()
    entry = data["stations"].get(name)
    if entry is None or abs(lat - entry["lat"]) > 0.0002 or abs(lng - entry["lng"]) > 0.0002:
        return [], None
    return entry["places"], data["checked_on"]
