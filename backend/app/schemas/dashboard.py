from datetime import datetime

from pydantic import BaseModel

from app.models.enums import ChargerStatus, ChargerType, Connector, ReservationStatus, UnmetReason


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
    id: int
    code: str
    charger_type: ChargerType
    power_kw: float
    connector: Connector
    price_per_kwh: float
    status: ChargerStatus
    reservations: list[BoardReservation]
    sessions: list[BoardSession]


class HourOut(BaseModel):
    hour: int
    utilisation_pct: float
    revenue: float


class UnmetOut(BaseModel):
    id: int
    created_at: datetime
    slot_start: datetime
    slot_end: datetime
    connector: Connector
    reason: UnmetReason
    suggested_station_name: str | None


class ExpansionOut(BaseModel):
    suggested: bool
    reason: str | None


class DashboardOut(BaseModel):
    station_id: int
    station_name: str
    now: datetime
    day_start: datetime
    day_end: datetime
    kpis: KpiOut
    chargers: list[BoardCharger]
    hourly: list[HourOut]
    unmet: list[UnmetOut]
    expansion: ExpansionOut
