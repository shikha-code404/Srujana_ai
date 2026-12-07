from datetime import date, datetime

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class LlmUsage(Base):
    """Token counts per user, local day and assistant, for the daily budgets.

    Holds counts only: never prompts, answers or tool results.
    """

    __tablename__ = "llm_usage"
    __table_args__ = (
        UniqueConstraint("user_id", "day", "feature"),
        CheckConstraint("feature IN ('operator', 'planner', 'briefing')", name="feature_valid"),
        CheckConstraint(
            "input_tokens >= 0 AND output_tokens >= 0 AND requests >= 0", name="counts_valid"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    day: Mapped[date] = mapped_column(Date, index=True)
    feature: Mapped[str] = mapped_column(String(20))
    input_tokens: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    output_tokens: Mapped[int] = mapped_column(Integer, server_default=text("0"))
    requests: Mapped[int] = mapped_column(Integer, server_default=text("0"))


class DatasetProvenance(Base):
    """Marks a database as holding generated data. The pilot database has no rows here."""

    __tablename__ = "dataset_provenance"
    __table_args__ = (CheckConstraint("kind IN ('synthetic')", name="kind_valid"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    kind: Mapped[str] = mapped_column(String(20))
    description: Mapped[str] = mapped_column(String(300))
    seed: Mapped[int | None]
    generated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    details: Mapped[dict] = mapped_column(JSONB, server_default=text("'{}'::jsonb"))
