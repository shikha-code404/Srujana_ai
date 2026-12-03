from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from app.models.enums import ChargerStatus, ChargerType, Connector, VehicleClass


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


class ScorePart(BaseModel):
    """One driver of a site score. `available` is false when there is nothing to measure."""

    key: Literal["growth", "charger_gap", "traffic", "access", "unmet", "utilisation", "waiting"]
    label: str
    points: float
    max_points: float
    available: bool
    sample_input: bool


class PaybackAssumptions(BaseModel):
    capex_inr_per_bay: int
    margin_inr_per_kwh: float
    kwh_per_bay_day_low: int
    kwh_per_bay_day_high: int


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
    utilisation_7d_pct: float | None
    mean_booking_start_delay_minutes: float | None
    mean_walk_in_wait_minutes: float | None
    measured_walk_ins_7d: int
    registration_source: Literal["vahan", "sample", "unavailable"]
    charger_count: int
    power_kw: int
    payback_years_low: float
    payback_years_high: float
    payback_assumptions: PaybackAssumptions
    score_parts: list[ScorePart]
    traffic_index: float | None
    access_index: float | None
    # Stations within 3 km that are nearer to this cell than to any other.
    station_ids: list[int]
    dc_charger_count: int
    window_start: datetime
    window_end: datetime
    registration_through: date | None


class StationCharger(BaseModel):
    id: int
    code: str
    charger_type: ChargerType
    connector: Connector
    power_kw: float
    status: ChargerStatus


class PlannerStation(BaseModel):
    id: int
    name: str
    address: str
    lat: float
    lng: float
    # The candidate cell this station's demand counts towards, if any.
    candidate_h3: str | None
    chargers: list[StationCharger]
