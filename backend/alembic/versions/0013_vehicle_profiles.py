"""Vehicle profiles, charger support and nearby places."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0013"
down_revision = "0012"
branch_labels = None
depends_on = None


def upgrade():
    op.create_table(
        "driver_vehicles",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("vehicle_class", sa.String(20), nullable=False),
        sa.Column("brand", sa.String(80), nullable=False),
        sa.Column("model", sa.String(80), nullable=False),
        sa.Column("variant", sa.String(80), nullable=False, server_default=""),
        sa.Column("model_year", sa.Integer(), nullable=False),
        sa.Column("connectors", postgresql.ARRAY(sa.String(20)), nullable=False),
        sa.Column("full_range_km", sa.Double(), nullable=False),
        sa.Column("battery_kwh", sa.Double()),
        sa.Column("odometer_km", sa.Double()),
        sa.Column("battery_health_pct", sa.Double()),
        sa.Column("health_measured_on", sa.Date()),
        sa.Column("max_ac_kw", sa.Double()),
        sa.Column("max_dc_kw", sa.Double()),
        sa.CheckConstraint("vehicle_class IN ('2W', '4W')", name="vehicle_class_valid"),
        sa.CheckConstraint("model_year BETWEEN 1990 AND 2100", name="model_year_valid"),
        sa.CheckConstraint("full_range_km > 0 AND full_range_km <= 1500", name="range_valid"),
        sa.CheckConstraint("battery_health_pct BETWEEN 1 AND 100", name="health_valid"),
    )
    op.create_index("ix_driver_vehicles_user_id", "driver_vehicles", ["user_id"])
    op.create_index(
        "uq_driver_vehicle_active",
        "driver_vehicles",
        ["user_id"],
        unique=True,
        postgresql_where=sa.text("active"),
    )
    op.add_column(
        "chargers",
        sa.Column(
            "supported_brands", postgresql.ARRAY(sa.String(80)), nullable=False, server_default="{}"
        ),
    )
    op.add_column(
        "chargers",
        sa.Column(
            "supported_models", postgresql.ARRAY(sa.String(80)), nullable=False, server_default="{}"
        ),
    )
    op.add_column(
        "chargers", sa.Column("access_notes", sa.String(300), nullable=False, server_default="")
    )
    op.add_column(
        "stations",
        sa.Column(
            "nearby_places",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )
    for table in ("chargers", "unmet_requests", "walk_in_arrivals"):
        op.drop_constraint(op.f(f"ck_{table}_connector_valid"), table, type_="check")
        op.create_check_constraint(
            "connector_valid",
            table,
            "connector IN ('CCS2', 'Type 2', 'CHAdeMO', 'LECCS', 'Type 6', 'Proprietary')",
        )
    op.execute("ALTER TABLE public.driver_vehicles ENABLE ROW LEVEL SECURITY")
    op.execute("REVOKE ALL ON public.driver_vehicles FROM PUBLIC")
    op.execute("REVOKE ALL ON SEQUENCE public.driver_vehicles_id_seq FROM PUBLIC")
    op.execute("""
        DO $migration$
        DECLARE role_name text;
        BEGIN
          FOR role_name IN SELECT rolname FROM pg_roles
            WHERE rolname IN ('anon', 'authenticated', 'service_role')
          LOOP
            EXECUTE format('REVOKE ALL ON public.driver_vehicles FROM %I', role_name);
            EXECUTE format('REVOKE ALL ON SEQUENCE public.driver_vehicles_id_seq FROM %I',
                           role_name);
          END LOOP;
          IF EXISTS (SELECT FROM pg_roles WHERE rolname='evconnect_runtime') THEN
            GRANT SELECT, INSERT, UPDATE ON public.driver_vehicles TO evconnect_runtime;
            GRANT INSERT, UPDATE ON public.users TO evconnect_runtime;
            GRANT UPDATE ON public.stations TO evconnect_runtime;
            GRANT USAGE ON SEQUENCE public.driver_vehicles_id_seq, public.users_id_seq
              TO evconnect_runtime;
            CREATE POLICY runtime_vehicle_access ON public.driver_vehicles TO evconnect_runtime
              USING (true) WITH CHECK (true);
          END IF;
        END $migration$;
    """)


def downgrade():
    for table in ("chargers", "unmet_requests", "walk_in_arrivals"):
        op.drop_constraint(op.f(f"ck_{table}_connector_valid"), table, type_="check")
        op.create_check_constraint(
            "connector_valid", table, "connector IN ('CCS2', 'Type 2', 'CHAdeMO')"
        )
    for column in ("supported_brands", "supported_models", "access_notes"):
        op.drop_column("chargers", column)
    op.drop_column("stations", "nearby_places")
    op.drop_table("driver_vehicles")
