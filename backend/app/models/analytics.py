"""Analytics tables. Created now, filled in Stage 5."""

from datetime import date, datetime

from geoalchemy2 import Geometry, WKBElement
from sqlalchemy import CheckConstraint, DateTime, Index, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.enums import VehicleClass, enum_check, str_enum


class EvRegistration(Base):
    __tablename__ = "ev_registrations"
    __table_args__ = (
        UniqueConstraint("state", "district", "rto_code", "month", "vehicle_class"),
        Index("ix_ev_registrations_district_month", "district", "month"),
        enum_check("vehicle_class", VehicleClass),
        CheckConstraint("count >= 0", name="count_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    state: Mapped[str] = mapped_column(String(80))
    district: Mapped[str] = mapped_column(String(80))
    rto_code: Mapped[str] = mapped_column(String(20))
    month: Mapped[date]
    vehicle_class: Mapped[VehicleClass] = mapped_column(str_enum(VehicleClass))
    count: Mapped[int]


class Cell(Base):
    __tablename__ = "cells"
    __table_args__ = (
        Index("ix_cells_centroid", "centroid", postgresql_using="gist"),
        CheckConstraint("resolution BETWEEN 0 AND 15", name="resolution_valid"),
    )

    h3_index: Mapped[str] = mapped_column(String(16), primary_key=True)
    resolution: Mapped[int]
    centroid: Mapped[WKBElement] = mapped_column(
        Geometry(geometry_type="POINT", srid=4326, spatial_index=False)
    )
    district: Mapped[str | None] = mapped_column(String(80), index=True)
    label: Mapped[str | None] = mapped_column(String(120))
    traffic_index: Mapped[float | None]
    access_index: Mapped[float | None]
    forecast_growth: Mapped[float | None]
    last_scored_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Forecast(Base):
    __tablename__ = "forecasts"
    __table_args__ = (
        UniqueConstraint("district", "vehicle_class", "month", "model_version"),
        enum_check("vehicle_class", VehicleClass),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    district: Mapped[str] = mapped_column(String(80))
    vehicle_class: Mapped[VehicleClass] = mapped_column(str_enum(VehicleClass))
    month: Mapped[date]
    predicted: Mapped[float]
    lower: Mapped[float]
    upper: Mapped[float]
    model_version: Mapped[str] = mapped_column(String(40))
