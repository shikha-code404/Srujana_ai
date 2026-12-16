from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import ChargerStatus, ChargerType, Connector
from app.schemas.nearby import MappedPlace, NearbyPlace


class ChargerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    station_id: int
    code: str
    charger_type: ChargerType
    power_kw: float
    connector: Connector
    price_per_kwh: float
    status: ChargerStatus
    last_seen_at: datetime | None
    supported_brands: list[str] = Field(default_factory=list)
    supported_models: list[str] = Field(default_factory=list)
    access_notes: str = ""
    compatible: bool | None = None


class StationSummary(BaseModel):
    id: int
    operator_id: int
    operator_name: str
    name: str
    short_name: str
    address: str
    lat: float
    lng: float
    corridor_km: float | None
    amenities: list[str]
    distance_km: float | None
    charger_count: int
    free_charger_count: int
    price_from: float | None = None
    compatibility_label: str = "Add your vehicle to check compatibility"
    amenities_rating: str = "Not assessed"


class StationDetail(StationSummary):
    chargers: list[ChargerOut]
    nearby_places: list[NearbyPlace] = Field(default_factory=list)
    mapped_places: list[MappedPlace] = Field(default_factory=list)
    mapped_places_checked_on: str | None = None
