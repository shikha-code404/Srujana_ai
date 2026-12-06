"""Versioned manufacturer references. Unknown specs stay unknown."""

import json
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl

from app.models.enums import Connector


class ManufacturerSource(BaseModel):
    title: str
    url: HttpUrl


class CatalogueVehicle(BaseModel):
    id: str
    vehicle_class: Literal["2W", "4W"]
    brand: str
    model: str
    variant: str
    battery_kwh: float = Field(gt=0)
    capacity_basis: str
    published_range_km: float = Field(gt=0)
    range_basis: str
    connectors: list[Connector]
    max_ac_kw: float | None = None
    max_dc_kw: float | None = None
    source_ids: list[str]
    notes: str


class VehicleCatalogue(BaseModel):
    version: str
    checked_on: str
    sources: dict[str, ManufacturerSource]
    vehicles: list[CatalogueVehicle]


@lru_cache
def catalogue() -> VehicleCatalogue:
    path = Path(__file__).resolve().parents[1] / "data" / "vehicle_catalogue.json"
    return VehicleCatalogue.model_validate(json.loads(path.read_text(encoding="utf-8")))
