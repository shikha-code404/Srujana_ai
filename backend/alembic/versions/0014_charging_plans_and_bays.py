"""Charging plans, immutable vehicle snapshots and physical bay occupancy."""

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision = "0014"
down_revision = "0013"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("reservations", sa.Column("vehicle_snapshot", postgresql.JSONB()))
    op.add_column(
        "reservations",
        sa.Column(
            "charging_plan",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
    )
    op.add_column("chargers", sa.Column("bay_occupied_since", sa.DateTime(timezone=True)))
    op.add_column("sessions", sa.Column("price_per_kwh", sa.Numeric(8, 2)))
    op.add_column("sessions", sa.Column("effective_power_kw", sa.Double()))
    op.add_column("driver_vehicles", sa.Column("catalogue_id", sa.String(80)))
    for table in ("chargers", "charger_status_events"):
        op.drop_constraint(op.f(f"ck_{table}_status_valid"), table, type_="check")
        op.create_check_constraint(
            "status_valid",
            table,
            "status IN ('available', 'charging', 'occupied', 'reserved', 'faulty', 'offline')",
        )
    op.execute("""UPDATE chargers c SET bay_occupied_since = s.started_at FROM sessions s
                  WHERE s.charger_id=c.id AND s.ended_at IS NULL""")
    op.execute("""UPDATE sessions s SET price_per_kwh=c.price_per_kwh, effective_power_kw=c.power_kw
                  FROM chargers c WHERE c.id=s.charger_id AND s.ended_at IS NULL""")


def downgrade():
    # Refuse a lossy rollback while occupied state is in use.
    for table in ("chargers", "charger_status_events"):
        op.drop_constraint(op.f(f"ck_{table}_status_valid"), table, type_="check")
        op.create_check_constraint(
            "status_valid",
            table,
            "status IN ('available', 'charging', 'reserved', 'faulty', 'offline')",
        )
    op.drop_column("driver_vehicles", "catalogue_id")
    op.drop_column("sessions", "effective_power_kw")
    op.drop_column("sessions", "price_per_kwh")
    op.drop_column("chargers", "bay_occupied_since")
    op.drop_column("reservations", "charging_plan")
    op.drop_column("reservations", "vehicle_snapshot")
