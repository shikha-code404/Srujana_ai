"""expected end, requested energy and meter start for sessions; one open session per charger

Revision ID: 0008
Revises: 0007

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("sessions", sa.Column("expected_end_at", sa.DateTime(timezone=True)))
    op.add_column("sessions", sa.Column("energy_requested_kwh", sa.Double))
    op.add_column("sessions", sa.Column("meter_start_wh", sa.Integer))
    op.create_index(
        "uq_sessions_open_per_charger",
        "sessions",
        ["charger_id"],
        unique=True,
        postgresql_where=sa.text("ended_at IS NULL"),
    )


def downgrade() -> None:
    op.drop_index("uq_sessions_open_per_charger", table_name="sessions")
    op.drop_column("sessions", "meter_start_wh")
    op.drop_column("sessions", "energy_requested_kwh")
    op.drop_column("sessions", "expected_end_at")
