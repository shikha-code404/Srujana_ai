"""reservations with no-overlap exclusion constraint

Revision ID: 0004
Revises: 0003
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None



def upgrade() -> None:
    # Lets a GiST index mix "=" on an integer with "&&" on a range.
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist")
    op.create_table(
        "reservations",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("charger_id", sa.Integer, nullable=False),
        sa.Column("user_id", sa.Integer, nullable=False),
        sa.Column("slot", postgresql.TSTZRANGE, nullable=False),
        sa.Column("status", sa.String(20), server_default="booked", nullable=False),
        sa.Column("deposit_amount", sa.Numeric(10, 2), nullable=False),
        sa.Column("qr_token", sa.String(64), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        postgresql.ExcludeConstraint(
            ("charger_id", "="),
            ("slot", "&&"),
            where=sa.text("status IN ('booked', 'checked_in')"),
            using="gist",
            name="ex_reservations_active_overlap",
        ),
        sa.CheckConstraint(
            "status IN ('booked', 'checked_in', 'completed', 'expired', 'cancelled')",
            name=op.f("ck_reservations_status_valid"),
        ),
        sa.CheckConstraint(
            "NOT isempty(slot) AND NOT lower_inf(slot) AND NOT upper_inf(slot)",
            name=op.f("ck_reservations_slot_bounded"),
        ),
        sa.CheckConstraint(
            "deposit_amount >= 0", name=op.f("ck_reservations_deposit_not_negative")
        ),
        sa.ForeignKeyConstraint(
            ["charger_id"], ["chargers.id"], name=op.f("fk_reservations_charger_id_chargers")
        ),
        sa.ForeignKeyConstraint(
            ["user_id"], ["users.id"], name=op.f("fk_reservations_user_id_users")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reservations")),
        sa.UniqueConstraint("qr_token", name=op.f("uq_reservations_qr_token")),
    )
    op.create_index(
        "ix_reservations_charger_id_slot",
        "reservations",
        ["charger_id", "slot"],
        postgresql_using="gist",
    )
    op.create_index(op.f("ix_reservations_user_id"), "reservations", ["user_id"])


def downgrade() -> None:
    op.drop_table("reservations")
    op.execute("DROP EXTENSION IF EXISTS btree_gist")
