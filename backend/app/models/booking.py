from datetime import datetime
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    false,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB, TSTZRANGE, ExcludeConstraint, Range
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.enums import (
    Connector,
    PaymentProvider,
    PaymentStatus,
    ReservationStatus,
    UnmetReason,
    enum_check,
    str_enum,
)

# Reservations in these states hold the charger, so they may never overlap.
ACTIVE_RESERVATION_SQL = "status IN ('booked', 'checked_in')"


def _created_at() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now())


class Reservation(Base):
    __tablename__ = "reservations"
    __table_args__ = (
        ExcludeConstraint(
            ("charger_id", "="),
            ("slot", "&&"),
            where=text(ACTIVE_RESERVATION_SQL),
            using="gist",
            name="ex_reservations_active_overlap",
        ),
        Index("ix_reservations_charger_id_slot", "charger_id", "slot", postgresql_using="gist"),
        enum_check("status", ReservationStatus),
        # An empty range overlaps nothing, so it would slip past the exclusion constraint.
        CheckConstraint(
            "NOT isempty(slot) AND NOT lower_inf(slot) AND NOT upper_inf(slot)",
            name="slot_bounded",
        ),
        CheckConstraint("deposit_amount >= 0", name="deposit_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    charger_id: Mapped[int] = mapped_column(ForeignKey("chargers.id"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    slot: Mapped[Range[datetime]] = mapped_column(TSTZRANGE)
    status: Mapped[ReservationStatus] = mapped_column(
        str_enum(ReservationStatus), server_default=ReservationStatus.BOOKED.value
    )
    deposit_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    qr_token: Mapped[str] = mapped_column(String(64), unique=True)
    created_at: Mapped[datetime] = _created_at()
    vehicle_snapshot: Mapped[dict | None] = mapped_column(JSONB)
    charging_plan: Mapped[dict] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))


class ChargingSession(Base):
    __tablename__ = "sessions"
    __table_args__ = (
        Index("ix_sessions_charger_id_started_at", "charger_id", "started_at"),
        Index(
            "uq_sessions_open_per_charger",
            "charger_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
        ),
        CheckConstraint("ended_at IS NULL OR ended_at >= started_at", name="ends_after_start"),
        CheckConstraint("is_walk_in = (reservation_id IS NULL)", name="walk_in_matches"),
        CheckConstraint("energy_kwh >= 0", name="energy_not_negative"),
        CheckConstraint("revenue >= 0", name="revenue_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    charger_id: Mapped[int] = mapped_column(ForeignKey("chargers.id"))
    reservation_id: Mapped[int | None] = mapped_column(ForeignKey("reservations.id"), index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expected_end_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    energy_requested_kwh: Mapped[float | None]
    meter_start_wh: Mapped[int | None]
    failure_reason: Mapped[str | None]
    energy_kwh: Mapped[float] = mapped_column(server_default=text("0"))
    revenue: Mapped[Decimal] = mapped_column(Numeric(10, 2), server_default=text("0"))
    is_walk_in: Mapped[bool] = mapped_column(server_default=false())
    price_per_kwh: Mapped[Decimal | None] = mapped_column(Numeric(8, 2))
    effective_power_kw: Mapped[float | None]


class WalkInArrival(Base):
    __tablename__ = "walk_in_arrivals"
    __table_args__ = (
        Index("ix_walk_in_arrivals_station_id_arrived_at", "station_id", "arrived_at"),
        enum_check("connector", Connector),
        CheckConstraint("energy_kwh > 0 AND energy_kwh <= 200", name="energy_valid"),
        CheckConstraint("session_id IS NULL OR dismissed_at IS NULL", name="one_outcome"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    station_id: Mapped[int] = mapped_column(ForeignKey("stations.id"))
    connector: Mapped[Connector] = mapped_column(str_enum(Connector))
    energy_kwh: Mapped[float | None]
    duration_minutes: Mapped[int | None]
    vehicle_id: Mapped[str | None]
    vehicle_model: Mapped[str | None]
    current_soc: Mapped[int | None]
    target_soc: Mapped[int | None]
    arrived_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    session_id: Mapped[int | None] = mapped_column(ForeignKey("sessions.id"), unique=True)
    dismissed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class UnmetRequest(Base):
    __tablename__ = "unmet_requests"
    __table_args__ = (
        Index("ix_unmet_requests_station_id_created_at", "station_id", "created_at"),
        enum_check("connector", Connector),
        enum_check("reason", UnmetReason),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    station_id: Mapped[int] = mapped_column(ForeignKey("stations.id"))
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    requested_slot: Mapped[Range[datetime]] = mapped_column(TSTZRANGE)
    connector: Mapped[Connector] = mapped_column(str_enum(Connector))
    reason: Mapped[UnmetReason] = mapped_column(str_enum(UnmetReason))
    nearby_result: Mapped[str | None]
    too_far: Mapped[bool] = mapped_column(server_default=false())
    suggested_station_id: Mapped[int | None] = mapped_column(ForeignKey("stations.id"))
    created_at: Mapped[datetime] = _created_at()


class Payment(Base):
    __tablename__ = "payments"
    __table_args__ = (
        enum_check("provider", PaymentProvider),
        enum_check("status", PaymentStatus),
        CheckConstraint("amount >= 0", name="amount_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    reservation_id: Mapped[int] = mapped_column(ForeignKey("reservations.id"), index=True)
    provider: Mapped[PaymentProvider] = mapped_column(str_enum(PaymentProvider))
    provider_ref: Mapped[str | None] = mapped_column(String(120))
    amount: Mapped[Decimal] = mapped_column(Numeric(10, 2))
    applied_amount: Mapped[Decimal | None] = mapped_column(Numeric(10, 2))
    status: Mapped[PaymentStatus] = mapped_column(str_enum(PaymentStatus))
    created_at: Mapped[datetime] = _created_at()
