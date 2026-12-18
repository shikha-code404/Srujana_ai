from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.enums import ChargerStatus, enum_check, str_enum


class ChargerStatusEvent(Base):
    """Status history, used for utilisation."""

    __tablename__ = "charger_status_events"
    __table_args__ = (
        Index("ix_charger_status_events_charger_id_at", "charger_id", "at"),
        enum_check("status", ChargerStatus),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    charger_id: Mapped[int] = mapped_column(ForeignKey("chargers.id", ondelete="CASCADE"))
    status: Mapped[ChargerStatus] = mapped_column(str_enum(ChargerStatus))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Maintenance(Base):
    __tablename__ = "charger_maintenance"
    id: Mapped[int] = mapped_column(primary_key=True)
    charger_id: Mapped[int] = mapped_column(
        ForeignKey("chargers.id", ondelete="CASCADE"), index=True
    )
    operator_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    work: Mapped[str]
