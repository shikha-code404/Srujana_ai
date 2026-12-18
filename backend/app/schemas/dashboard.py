from datetime import date, datetime
from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

from app.models.enums import ChargerStatus, ChargerType, Connector, ReservationStatus, UnmetReason


class BayCodeOut(BaseModel):
    """What to print at a charger's bay for app check-in."""

    charger_id: int
    charger_code: str
    connector: Connector
    qr_text: str


class OperatorStationOut(BaseModel):
    id: int
    name: str
    short_name: str
    charger_count: int


class KpiOut(BaseModel):
    utilisation_pct: float
    revenue: float
    unmet_7d: int
    peak_occupancy_pct: float
    peak_at: datetime | None
    mean_walk_in_wait_minutes: float | None
    measured_walk_ins_7d: int


class ChargerCreate(BaseModel):
    code: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, to_upper=True, pattern=r"^[A-Z0-9][A-Z0-9_-]{0,19}$"
        ),
    ]
    charger_type: ChargerType
    connector: Connector
    power_kw: float = Field(gt=0, le=1000)
    price_per_kwh: Decimal = Field(ge=0, max_digits=8, decimal_places=2)

    supported_brands: list[str] = Field(default_factory=list, max_length=30)
    supported_models: list[str] = Field(default_factory=list, max_length=50)
    access_notes: str = Field(default="", max_length=300)

    @model_validator(mode="after")
    def compatible_type(self) -> "ChargerCreate":
        self.supported_brands = sorted({b.strip() for b in self.supported_brands if b.strip()})
        self.supported_models = sorted({m.strip() for m in self.supported_models if m.strip()})
        if any(len(value) > 80 for value in self.supported_brands + self.supported_models):
            raise ValueError("Brand and model names must fit within 80 characters")
        if self.connector.two_wheeler and not self.supported_brands:
            raise ValueError("Declare supported brands for two-wheeler chargers")
        if self.connector == Connector.PROPRIETARY and not self.supported_models:
            raise ValueError("Declare supported models for proprietary chargers")
        ac_connector = self.connector == Connector.TYPE2
        if not self.connector.two_wheeler and ac_connector != (self.charger_type == ChargerType.AC):
            raise ValueError("use AC with Type 2 or DC with CCS2 or CHAdeMO")
        return self


class WalkInArrivalOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    connector: Connector
    energy_kwh: float | None
    duration_minutes: int | None
    vehicle_id: str | None
    vehicle_model: str | None
    current_soc: int | None
    target_soc: int | None
    arrived_at: datetime


class WalkInActivity(WalkInArrivalOut):
    bay: str
    started_at: datetime
    ended_at: datetime | None
    delivered_kwh: float
    amount: float


class BoardReservation(BaseModel):
    id: int
    start: datetime
    end: datetime
    status: ReservationStatus
    driver_name: str


class BoardSession(BaseModel):
    id: int
    start: datetime
    end: datetime
    open: bool
    walk_in: bool
    energy_kwh: float
    revenue: float


class BoardCharger(BaseModel):
    next_reservation_at: datetime | None
    id: int
    code: str
    charger_type: ChargerType
    power_kw: float
    connector: Connector
    price_per_kwh: float
    status: ChargerStatus
    supported_brands: list[str] = Field(default_factory=list)
    supported_models: list[str] = Field(default_factory=list)
    access_notes: str = ""
    bay_occupied_since: datetime | None = None
    charging_finished: bool = False
    bay_release_required: bool = False
    overstay_minutes: int = 0
    reservations: list[BoardReservation]
    sessions: list[BoardSession]


class BayRelease(BaseModel):
    bay_confirmed_clear: bool

    @model_validator(mode="after")
    def confirmed(self):
        if not self.bay_confirmed_clear:
            raise ValueError("Verify the vehicle has left and the bay is clear")
        return self


class HourOut(BaseModel):
    hour: int
    utilisation_pct: float
    revenue: float
    scheduled_pct: float = 0


class UnmetSummary(BaseModel):
    connector: Connector
    reason: UnmetReason
    requests: int


class DemandHour(BaseModel):
    hour: int
    requests: int


class ExpansionOut(BaseModel):
    suggested: bool
    reason: str | None


class StationDay(BaseModel):
    day: date
    completed_sessions: int
    energy_kwh: float
    revenue: float
    unmet_requests: int


class StationOutlook(BaseModel):
    day: date
    comparison_days: int
    peak_hour: int
    expected_utilisation_pct: float
    average_daily_revenue: float


class BayUsage(BaseModel):
    charger_id: int
    sessions: int
    minutes: float
    revenue: float


class DashboardOut(BaseModel):
    bay_usage: list[BayUsage]
    occupancy_by_hour: list[float]
    simulated_sessions: int
    history: list[StationDay]
    outlook: StationOutlook | None
    walkin_buffer_minutes: int
    walkin_time_factor: float
    station_id: int
    station_name: str
    now: datetime
    day_start: datetime
    day_end: datetime
    kpis: KpiOut
    chargers: list[BoardCharger]
    hourly: list[HourOut]
    walk_in_arrivals: list[WalkInArrivalOut]
    walk_in_activity: list[WalkInActivity]
    unmet: list[UnmetSummary]
    unmet_by_hour: list[DemandHour]
    expansion: ExpansionOut
