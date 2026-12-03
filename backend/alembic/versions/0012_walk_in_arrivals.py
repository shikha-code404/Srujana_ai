"""Record walk-in arrivals and their charging sessions.

Revision ID: 0012
Revises: 0011
"""

import sqlalchemy as sa

from alembic import op

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "walk_in_arrivals",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("station_id", sa.Integer(), sa.ForeignKey("stations.id"), nullable=False),
        sa.Column("connector", sa.String(20), nullable=False),
        sa.Column("energy_kwh", sa.Double(), nullable=False),
        sa.Column("arrived_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("session_id", sa.Integer(), sa.ForeignKey("sessions.id"), unique=True),
        sa.Column("dismissed_at", sa.DateTime(timezone=True)),
        sa.CheckConstraint("connector IN ('CCS2', 'Type 2', 'CHAdeMO')", name="connector_valid"),
        sa.CheckConstraint("energy_kwh > 0 AND energy_kwh <= 200", name="energy_valid"),
        sa.CheckConstraint("session_id IS NULL OR dismissed_at IS NULL", name="one_outcome"),
    )
    op.create_index("ix_walk_in_arrivals_station_id_arrived_at", "walk_in_arrivals", ["station_id", "arrived_at"])
    op.execute("ALTER TABLE public.walk_in_arrivals ENABLE ROW LEVEL SECURITY")
    op.execute("""
        REVOKE ALL ON TABLE public.walk_in_arrivals FROM PUBLIC;
        REVOKE ALL ON SEQUENCE public.walk_in_arrivals_id_seq FROM PUBLIC;
        DO $migration$
        DECLARE api_role text;
        BEGIN
            FOR api_role IN SELECT rolname FROM pg_roles
                WHERE rolname IN ('anon', 'authenticated', 'service_role')
            LOOP
                EXECUTE format('REVOKE ALL ON TABLE public.walk_in_arrivals FROM %I', api_role);
                EXECUTE format('REVOKE ALL ON SEQUENCE public.walk_in_arrivals_id_seq FROM %I', api_role);
            END LOOP;
        END
        $migration$;
    """)


def downgrade() -> None:
    op.drop_table("walk_in_arrivals")
