from datetime import datetime

from pydantic import AwareDatetime, BaseModel, Field, model_validator

from app.models.enums import ChargerStatus, Connector, PaymentStatus, ReservationStatus, UnmetReason


class ReservationCreate(BaseModel):
    station_id: int
    connector: Connector
    slot_start: AwareDatetime
    charger_id: int | None = None
    energy_kwh: float | None = Field(default=None, gt=0, le=200, allow_inf_nan=False)
    current_soc: float | None = Field(default=None, ge=0, lt=100, allow_inf_nan=False)
    target_soc: float | None = Field(default=None, gt=0, le=100, allow_inf_nan=False)
    duration_minutes: int | None = Field(default=None, ge=15, le=480, multiple_of=15)

    @model_validator(mode="after")
    def charging_target(self):
        if (self.current_soc is None) != (self.target_soc is None):
            raise ValueError("Supply both current and target charge percentages")
        if self.current_soc is not None and self.target_soc <= self.current_soc:
            raise ValueError("Target charge must exceed current charge")
        if (
            sum(
                (
                    self.energy_kwh is not None,
                    self.current_soc is not None,
                    self.duration_minutes is not None,
                )
            )
            > 1
        ):
            raise ValueError("Choose one of energy, charge target, or duration")
        return self


class ChargingPlan(BaseModel):
    energy_kwh: float | None = None
    current_soc: float | None = None
    target_soc: float | None = None
    effective_power_kw: float | None = None
    charging_minutes: int | None = None
    reserved_minutes: int
    buffer_minutes: int = 0
    price_per_kwh: float
    estimated_cost: float | None = None
    assumptions: str


class BookingQuote(BaseModel):
    charger_id: int
    charger_code: str
    available: bool
    slot_start: datetime
    slot_end: datetime
    deposit_amount: float | None = None
    plan: ChargingPlan


class CheckIn(BaseModel):
    """The booking's own QR token (the check-in button), or the code scanned from the
    QR printed at the charger's bay (the mobile app). Exactly one is required."""

    qr_token: str | None = Field(default=None, min_length=1, max_length=64)
    bay_code: str | None = Field(default=None, min_length=1, max_length=80)

    @model_validator(mode="after")
    def _one_proof(self) -> "CheckIn":
        if (self.qr_token is None) == (self.bay_code is None):
            raise ValueError("Send either qr_token or bay_code")
        return self


class FinalBill(BaseModel):
    energy_kwh: float
    total: float
    deposit_applied: float
    deposit_returned: float
    balance_due: float


class ReservationOut(BaseModel):
    bill: FinalBill | None = None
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
    charging_plan: ChargingPlan | None = None
    vehicle_snapshot: dict | None = None
    bay_occupied: bool = False
    charging_completed_at: datetime | None = None
    reminder: str | None = None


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


class ArrivalCreate(BaseModel):
    connector: Connector
    vehicle_id: str | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=480)
    current_soc: int | None = Field(default=None, ge=0, lt=100)
    target_soc: int | None = Field(default=None, gt=0, le=100)
    energy_kwh: float | None = Field(default=None, gt=0, le=200, allow_inf_nan=False)

    @model_validator(mode="after")
    def check_request(self):
        if (
            sum(x is not None for x in (self.energy_kwh, self.duration_minutes, self.target_soc))
            != 1
        ):
            raise ValueError("Choose exactly one charging target")
        if (self.current_soc is None) != (self.target_soc is None):
            raise ValueError("Enter both battery percentages")
        if self.target_soc is not None and (
            not self.vehicle_id or self.target_soc <= self.current_soc
        ):
            raise ValueError("Choose a vehicle and a higher target percentage")
        return self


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
