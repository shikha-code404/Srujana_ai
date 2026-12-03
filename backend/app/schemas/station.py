from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.models.enums import ChargerStatus, ChargerType, Connector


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


class StationSummary(BaseModel):
    id: int
    operator_id: int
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


class StationDetail(StationSummary):
    chargers: list[ChargerOut]
