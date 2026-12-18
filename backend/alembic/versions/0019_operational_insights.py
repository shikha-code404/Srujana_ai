"""Record nearby coverage, technical failures and completed maintenance."""

import sqlalchemy as sa

from alembic import op

revision = "0019"
down_revision = "0018"


def upgrade():
    op.add_column("unmet_requests", sa.Column("nearby_result", sa.String()))
    op.add_column(
        "unmet_requests",
        sa.Column("too_far", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column("sessions", sa.Column("failure_reason", sa.String()))
    op.create_table(
        "charger_maintenance",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "charger_id",
            sa.Integer(),
            sa.ForeignKey("chargers.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("operator_user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("work", sa.String(), nullable=False),
    )
    op.create_index("ix_charger_maintenance_charger_id", "charger_maintenance", ["charger_id"])
    op.execute("""
        ALTER TABLE public.charger_maintenance ENABLE ROW LEVEL SECURITY;
        REVOKE ALL ON public.charger_maintenance FROM PUBLIC;
        REVOKE ALL ON SEQUENCE public.charger_maintenance_id_seq FROM PUBLIC;
        DO $migration$
        DECLARE api_role text;
        BEGIN
            FOR api_role IN SELECT rolname FROM pg_roles
                WHERE rolname IN ('anon', 'authenticated', 'service_role')
            LOOP
                EXECUTE format('REVOKE ALL ON public.charger_maintenance FROM %I', api_role);
                EXECUTE format(
                    'REVOKE ALL ON SEQUENCE public.charger_maintenance_id_seq FROM %I', api_role
                );
            END LOOP;
        END
        $migration$;
    """)


def downgrade():
    op.drop_table("charger_maintenance")
    op.drop_column("sessions", "failure_reason")
    op.drop_column("unmet_requests", "too_far")
    op.drop_column("unmet_requests", "nearby_result")
