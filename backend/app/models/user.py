from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.enums import Role, VehicleClass, enum_check, str_enum


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        enum_check("role", Role),
        CheckConstraint("(email IS NULL) <> (username IS NULL)", name="one_login"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str | None] = mapped_column(String(254), unique=True)
    username: Mapped[str | None] = mapped_column(String(32), unique=True)
    needs_vehicle: Mapped[bool] = mapped_column(Boolean, server_default="false")
    password_hash: Mapped[str] = mapped_column(String(128))
    role: Mapped[Role] = mapped_column(str_enum(Role))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class DriverVehicle(Base):
    __tablename__ = "driver_vehicles"
    catalogue_id: Mapped[str | None] = mapped_column(String(80))
    __table_args__ = (
        CheckConstraint("vehicle_class IN ('2W', '4W')", name="vehicle_class_valid"),
        CheckConstraint("model_year BETWEEN 1990 AND 2100", name="model_year_valid"),
        CheckConstraint("full_range_km > 0 AND full_range_km <= 1500", name="range_valid"),
        CheckConstraint("battery_health_pct BETWEEN 1 AND 100", name="health_valid"),
        Index("uq_driver_vehicle_active", "user_id", unique=True, postgresql_where=text("active")),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    active: Mapped[bool] = mapped_column(Boolean, server_default="true")
    vehicle_class: Mapped[VehicleClass] = mapped_column(str_enum(VehicleClass))
    brand: Mapped[str] = mapped_column(String(80))
    model: Mapped[str] = mapped_column(String(80))
    variant: Mapped[str] = mapped_column(String(80), server_default="")
    model_year: Mapped[int]
    connectors: Mapped[list[str]] = mapped_column(ARRAY(String(20)))
    full_range_km: Mapped[float]
    battery_kwh: Mapped[float | None]
    odometer_km: Mapped[float | None]
    battery_health_pct: Mapped[float | None]
    health_measured_on: Mapped[date | None] = mapped_column(Date)
    max_ac_kw: Mapped[float | None]
    max_dc_kw: Mapped[float | None]


class Operator(Base):
    __tablename__ = "operators"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    contact_email: Mapped[str] = mapped_column(String(254))


class OperatorUser(Base):
    """Which users manage which operator."""

    __tablename__ = "operator_users"

    operator_id: Mapped[int] = mapped_column(
        ForeignKey("operators.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )


class OperatorStationAssignment(Base):
    """An operator login has one assigned station."""

    __tablename__ = "operator_station_assignments"

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    station_id: Mapped[int] = mapped_column(
        ForeignKey("stations.id", ondelete="CASCADE"), index=True
    )
