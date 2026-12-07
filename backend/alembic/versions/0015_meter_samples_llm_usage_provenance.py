"""Meter samples for charger health, LLM token usage for budgets, dataset provenance.

Additive only: three new tables, nothing existing is altered or backfilled.

Revision ID: 0015
Revises: 0014
"""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0015"
down_revision = "0014"
branch_labels = None
depends_on = None

TABLES = ("meter_samples", "llm_usage", "dataset_provenance")


def _lock_down(table: str) -> None:
    """Same treatment as every app table: RLS on, no Supabase Data API access."""
    op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY")
    op.execute(f"""
        REVOKE ALL ON TABLE public.{table} FROM PUBLIC;
        REVOKE ALL ON SEQUENCE public.{table}_id_seq FROM PUBLIC;
        DO $migration$
        DECLARE api_role text;
        BEGIN
            FOR api_role IN SELECT rolname FROM pg_roles
                WHERE rolname IN ('anon', 'authenticated', 'service_role')
            LOOP
                EXECUTE format('REVOKE ALL ON TABLE public.{table} FROM %I', api_role);
                EXECUTE format('REVOKE ALL ON SEQUENCE public.{table}_id_seq FROM %I', api_role);
            END LOOP;
        END
        $migration$;
    """)


def upgrade() -> None:
    op.create_table(
        "meter_samples",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column(
            "session_id",
            sa.Integer(),
            sa.ForeignKey("sessions.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "charger_id",
            sa.Integer(),
            sa.ForeignKey("chargers.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("energy_wh", sa.Double(), nullable=False),
        sa.Column("power_w", sa.Double()),
        sa.CheckConstraint("energy_wh >= 0", name="energy_not_negative"),
        sa.CheckConstraint("power_w IS NULL OR power_w >= 0", name="power_not_negative"),
    )
    op.create_index("ix_meter_samples_charger_id_at", "meter_samples", ["charger_id", "at"])
    op.create_index("ix_meter_samples_session_id_at", "meter_samples", ["session_id", "at"])

    op.create_table(
        "llm_usage",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("feature", sa.String(20), nullable=False),
        sa.Column("input_tokens", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("output_tokens", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.Column("requests", sa.Integer(), nullable=False, server_default=sa.text("0")),
        sa.UniqueConstraint("user_id", "day", "feature"),
        sa.CheckConstraint(
            "feature IN ('operator', 'planner', 'briefing')", name="feature_valid"
        ),
        sa.CheckConstraint(
            "input_tokens >= 0 AND output_tokens >= 0 AND requests >= 0", name="counts_valid"
        ),
    )
    op.create_index("ix_llm_usage_user_id", "llm_usage", ["user_id"])
    op.create_index("ix_llm_usage_day", "llm_usage", ["day"])

    op.create_table(
        "dataset_provenance",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("kind", sa.String(20), nullable=False),
        sa.Column("description", sa.String(300), nullable=False),
        sa.Column("seed", sa.Integer()),
        sa.Column(
            "generated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column(
            "details",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.CheckConstraint("kind IN ('synthetic')", name="kind_valid"),
    )

    for table in TABLES:
        _lock_down(table)


def downgrade() -> None:
    for table in reversed(TABLES):
        op.drop_table(table)
