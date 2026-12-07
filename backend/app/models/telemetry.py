from datetime import datetime

from sqlalchemy import BigInteger, CheckConstraint, DateTime, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class MeterSample(Base):
    """OCPP energy register readings during a session, at most one a minute.

    Power is derived from consecutive readings; `power_w` holds a reported
    Power.Active.Import value when the charger sends one.
    """

    __tablename__ = "meter_samples"
    __table_args__ = (
        Index("ix_meter_samples_charger_id_at", "charger_id", "at"),
        Index("ix_meter_samples_session_id_at", "session_id", "at"),
        CheckConstraint("energy_wh >= 0", name="energy_not_negative"),
        CheckConstraint("power_w IS NULL OR power_w >= 0", name="power_not_negative"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("sessions.id", ondelete="CASCADE"))
    charger_id: Mapped[int] = mapped_column(ForeignKey("chargers.id", ondelete="CASCADE"))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    energy_wh: Mapped[float]
    power_w: Mapped[float | None]
