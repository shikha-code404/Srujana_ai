from datetime import datetime
from decimal import Decimal

from geoalchemy2 import Geometry, WKBElement
from sqlalchemy import (
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    UniqueConstraint,
    text,
    true,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.enums import ChargerStatus, ChargerType, Connector, enum_check, str_enum


class Station(Base):
    __tablename__ = "stations"
    __table_args__ = (
        Index("ix_stations_location", "location", postgresql_using="gist"),
        # Used by metre-based "near me" queries (see repositories/stations.py).
        Index("ix_stations_location_geog", text("geography(location)"), postgresql_using="gist"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    operator_id: Mapped[int] = mapped_column(ForeignKey("operators.id"), index=True)
    name: Mapped[str] = mapped_column(String(160), unique=True)
    short_name: Mapped[str] = mapped_column(String(60))
    address: Mapped[str] = mapped_column(String(300))
    location: Mapped[WKBElement] = mapped_column(
        Geometry(geometry_type="POINT", srid=4326, spatial_index=False)
    )
    corridor_km: Mapped[float | None]
    amenities: Mapped[list[str]] = mapped_column(JSONB, server_default=text("'[]'::jsonb"))
    nearby_places: Mapped[list[dict]] = mapped_column(JSONB, server_default=text("'[]'::jsonb"))
    is_active: Mapped[bool] = mapped_column(server_default=true())

    chargers: Mapped[list["Charger"]] = relationship(
        back_populates="station", order_by="Charger.code"
    )


class Charger(Base):
    __tablename__ = "chargers"
    __table_args__ = (
        UniqueConstraint("station_id", "code"),
        enum_check("charger_type", ChargerType),
        enum_check("connector", Connector),
        enum_check("status", ChargerStatus),
        CheckConstraint("power_kw > 0", name="power_positive"),
        CheckConstraint("price_per_kwh >= 0", name="price_not_negative"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    station_id: Mapped[int] = mapped_column(
        ForeignKey("stations.id", ondelete="CASCADE"), index=True
    )
    code: Mapped[str] = mapped_column(String(20))
    charger_type: Mapped[ChargerType] = mapped_column(str_enum(ChargerType))
    power_kw: Mapped[float]
    connector: Mapped[Connector] = mapped_column(str_enum(Connector))
    supported_brands: Mapped[list[str]] = mapped_column(ARRAY(String(80)), server_default="{}")
    supported_models: Mapped[list[str]] = mapped_column(ARRAY(String(80)), server_default="{}")
    access_notes: Mapped[str] = mapped_column(String(300), server_default="")
    price_per_kwh: Mapped[Decimal] = mapped_column(Numeric(8, 2))
    ocpp_id: Mapped[str] = mapped_column(String(64), unique=True)
    status: Mapped[ChargerStatus] = mapped_column(
        str_enum(ChargerStatus), server_default=ChargerStatus.OFFLINE.value
    )
    last_seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    bay_occupied_since: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    station: Mapped[Station] = relationship(back_populates="chargers")
