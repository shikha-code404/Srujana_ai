"""stations and chargers

Revision ID: 0003
Revises: 0002
"""

from collections.abc import Sequence

import sqlalchemy as sa
from geoalchemy2 import Geometry
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None



def upgrade() -> None:
    op.create_table(
        "stations",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("operator_id", sa.Integer, nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("short_name", sa.String(60), nullable=False),
        sa.Column("address", sa.String(300), nullable=False),
        sa.Column(
            "location",
            Geometry(geometry_type="POINT", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column("corridor_km", sa.Double, nullable=True),
        sa.Column(
            "amenities", postgresql.JSONB, server_default=sa.text("'[]'::jsonb"), nullable=False
        ),
        sa.Column("is_active", sa.Boolean, server_default=sa.true(), nullable=False),
        sa.ForeignKeyConstraint(
            ["operator_id"], ["operators.id"], name=op.f("fk_stations_operator_id_operators")
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_stations")),
        sa.UniqueConstraint("name", name=op.f("uq_stations_name")),
    )
    op.create_index(op.f("ix_stations_operator_id"), "stations", ["operator_id"])
    op.create_index("ix_stations_location", "stations", ["location"], postgresql_using="gist")
    op.create_index(
        "ix_stations_location_geog",
        "stations",
        [sa.text("geography(location)")],
        postgresql_using="gist",
    )

    op.create_table(
        "chargers",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("station_id", sa.Integer, nullable=False),
        sa.Column("code", sa.String(20), nullable=False),
        sa.Column("charger_type", sa.String(20), nullable=False),
        sa.Column("power_kw", sa.Double, nullable=False),
        sa.Column("connector", sa.String(20), nullable=False),
        sa.Column("price_per_kwh", sa.Numeric(8, 2), nullable=False),
        sa.Column("ocpp_id", sa.String(64), nullable=False),
        sa.Column("status", sa.String(20), server_default="offline", nullable=False),
        sa.Column("last_seen_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "charger_type IN ('AC', 'DC')", name=op.f("ck_chargers_charger_type_valid")
        ),
        sa.CheckConstraint(
            "connector IN ('CCS2', 'Type 2', 'CHAdeMO')", name=op.f("ck_chargers_connector_valid")
        ),
        sa.CheckConstraint(
            "status IN ('available', 'charging', 'reserved', 'faulty', 'offline')",
            name=op.f("ck_chargers_status_valid"),
        ),
        sa.CheckConstraint("power_kw > 0", name=op.f("ck_chargers_power_positive")),
        sa.CheckConstraint("price_per_kwh >= 0", name=op.f("ck_chargers_price_not_negative")),
        sa.ForeignKeyConstraint(
            ["station_id"],
            ["stations.id"],
            name=op.f("fk_chargers_station_id_stations"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_chargers")),
        sa.UniqueConstraint("station_id", "code", name=op.f("uq_chargers_station_id_code")),
        sa.UniqueConstraint("ocpp_id", name=op.f("uq_chargers_ocpp_id")),
    )
    op.create_index(op.f("ix_chargers_station_id"), "chargers", ["station_id"])


def downgrade() -> None:
    op.drop_table("chargers")
    op.drop_table("stations")
