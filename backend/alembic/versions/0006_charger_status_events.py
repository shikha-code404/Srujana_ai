"""charger status history

Revision ID: 0006
Revises: 0005
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None



def upgrade() -> None:
    op.create_table(
        "charger_status_events",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("charger_id", sa.Integer, nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(
            "status IN ('available', 'charging', 'reserved', 'faulty', 'offline')",
            name=op.f("ck_charger_status_events_status_valid"),
        ),
        sa.ForeignKeyConstraint(
            ["charger_id"],
            ["chargers.id"],
            name=op.f("fk_charger_status_events_charger_id_chargers"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_charger_status_events")),
    )
    op.create_index(
        "ix_charger_status_events_charger_id_at", "charger_status_events", ["charger_id", "at"]
    )


def downgrade() -> None:
    op.drop_table("charger_status_events")
