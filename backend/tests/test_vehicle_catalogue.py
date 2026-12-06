import json
from pathlib import Path

from app.models.enums import Connector
from app.services.vehicle_catalogue import catalogue

CATALOGUE_PATH = Path(__file__).resolve().parents[1] / "app" / "data" / "vehicle_catalogue.json"
REQUIRED_FIELDS = {
    "id",
    "vehicle_class",
    "brand",
    "model",
    "variant",
    "battery_kwh",
    "capacity_basis",
    "published_range_km",
    "range_basis",
    "connectors",
    "max_ac_kw",
    "source_ids",
    "notes",
}
CLASS_LIMITS = {
    "2W": {"battery": (0.5, 25), "range": (20, 800)},
    "3W": {"battery": (1, 60), "range": (20, 600)},
    "4W": {"battery": (5, 300), "range": (20, 1500)},
}


def test_vehicle_catalogue_has_valid_references_and_specs():
    raw = json.loads(CATALOGUE_PATH.read_text(encoding="utf-8"))
    loaded = catalogue()
    ids = [vehicle["id"] for vehicle in raw["vehicles"]]

    assert len(ids) == len(set(ids))
    assert set(raw["sources"]) == set(loaded.sources)
    for source in raw["sources"].values():
        assert source.get("title")
        assert source.get("url")

    known_connectors = {connector.value for connector in Connector}
    for vehicle in raw["vehicles"]:
        assert set(vehicle) == REQUIRED_FIELDS
        assert vehicle["capacity_basis"].strip()
        assert vehicle["range_basis"].strip()
        assert vehicle["notes"].strip()
        assert vehicle["source_ids"]
        assert set(vehicle["source_ids"]) <= set(raw["sources"])
        assert set(vehicle["connectors"]) <= known_connectors

        limits = CLASS_LIMITS[vehicle["vehicle_class"]]
        battery = vehicle["battery_kwh"]
        published_range = vehicle["published_range_km"]
        assert battery is None or limits["battery"][0] <= battery <= limits["battery"][1]
        assert (
            published_range is None or limits["range"][0] <= published_range <= limits["range"][1]
        )
        if battery is None:
            assert vehicle["capacity_basis"].strip()
        if published_range is None:
            assert vehicle["range_basis"].strip()
