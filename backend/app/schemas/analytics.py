from datetime import date
from typing import Literal

from pydantic import BaseModel

from app.models.enums import Connector, VehicleClass


class RegistrationPoint(BaseModel):
    month: date
    count: int


class ForecastPoint(BaseModel):
    month: date
    predicted: int
    lower: int
    upper: int


class ForecastSeries(BaseModel):
    district: str
    vehicle_class: VehicleClass
    sample: bool
    history: list[RegistrationPoint]
    forecast: list[ForecastPoint]
    backtest_mae: float | None
    seasonal_naive_mae: float | None


class SiteRecommendation(BaseModel):
    h3_index: str
    label: str
    district: str | None
    lat: float
    lng: float
    boundary: list[tuple[float, float]]
    score: float
    projected_4w_growth_pct: float | None
    nearby_fast_chargers: int
    unmet_7d: int
    utilisation_7d_pct: float
    mean_booking_start_delay_minutes: float | None
    mean_walk_in_wait_minutes: float | None
    measured_walk_ins_7d: int
    registration_source: Literal["vahan", "sample", "unavailable"]
    charger_count: int
    power_kw: int
    payback_years_low: float
    payback_years_high: float


class StationCharger(BaseModel):
    connector: Connector
    power_kw: float


class PlannerStation(BaseModel):
    id: int
    name: str
    lat: float
    lng: float
    chargers: list[StationCharger]
