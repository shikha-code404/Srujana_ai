from datetime import datetime

from pydantic import AwareDatetime, BaseModel, Field

from app.models.enums import ChargerStatus, Connector, PaymentStatus, ReservationStatus, UnmetReason


class ReservationCreate(BaseModel):
    station_id: int
    connector: Connector
    slot_start: AwareDatetime


class CheckIn(BaseModel):
    qr_token: str = Field(min_length=1, max_length=64)


class ReservationOut(BaseModel):
    id: int
    station_id: int
    station_name: str
    charger_id: int
    charger_code: str
    slot_start: datetime
    slot_end: datetime
    status: ReservationStatus
    deposit_amount: float
    deposit_status: PaymentStatus | None
    qr_token: str
    created_at: datetime


class AlternativeOut(BaseModel):
    station_id: int
    station_name: str
    charger_id: int
    charger_code: str
    power_kw: float
    distance_km: float


class BookingResult(BaseModel):
    unmet: bool
    reservation: ReservationOut | None = None
    unmet_request_id: int | None = None
    reason: UnmetReason | None = None
    alternative: AlternativeOut | None = None


class WalkInCreate(BaseModel):
    energy_kwh: float = Field(gt=0, le=200)
    connector: Connector


class RejectionOut(BaseModel):
    charger_id: int
    charger_code: str
    reason: str


class WalkInOut(BaseModel):
    accepted: bool
    session_id: int | None = None
    charger_id: int | None = None
    charger_code: str | None = None
    predicted_minutes: int | None = None
    predicted_end: datetime | None = None
    rejected: list[RejectionOut]


class FaultOut(BaseModel):
    charger_id: int
    status: ChargerStatus
    moved_reservation_ids: list[int] = []
    cancelled_reservation_ids: list[int] = []
