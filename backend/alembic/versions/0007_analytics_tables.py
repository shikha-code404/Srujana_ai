"""analytics tables (filled in Stage 5)

Revision ID: 0007
Revises: 0006
"""

from collections.abc import Sequence

import sqlalchemy as sa
from geoalchemy2 import Geometry

from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None



VEHICLE_CLASSES = "vehicle_class IN ('2W', '3W', '4W', 'other')"


def upgrade() -> None:
    op.create_table(
        "ev_registrations",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("state", sa.String(80), nullable=False),
        sa.Column("district", sa.String(80), nullable=False),
        sa.Column("rto_code", sa.String(20), nullable=False),
        sa.Column("month", sa.Date, nullable=False),
        sa.Column("vehicle_class", sa.String(20), nullable=False),
        sa.Column("count", sa.Integer, nullable=False),
        sa.CheckConstraint(VEHICLE_CLASSES, name=op.f("ck_ev_registrations_vehicle_class_valid")),
        sa.CheckConstraint("count >= 0", name=op.f("ck_ev_registrations_count_not_negative")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_ev_registrations")),
        sa.UniqueConstraint(
            "state",
            "district",
            "rto_code",
            "month",
            "vehicle_class",
            name=op.f("uq_ev_registrations_state_district_rto_code_month_vehicle_class"),
        ),
    )
    op.create_index("ix_ev_registrations_district_month", "ev_registrations", ["district", "month"])

    op.create_table(
        "cells",
        sa.Column("h3_index", sa.String(16), nullable=False),
        sa.Column("resolution", sa.Integer, nullable=False),
        sa.Column(
            "centroid",
            Geometry(geometry_type="POINT", srid=4326, spatial_index=False),
            nullable=False,
        ),
        sa.Column("district", sa.String(80), nullable=True),
        sa.Column("traffic_index", sa.Double, nullable=True),
        sa.Column("forecast_growth", sa.Double, nullable=True),
        sa.Column("last_scored_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint(
            "resolution BETWEEN 0 AND 15", name=op.f("ck_cells_resolution_valid")
        ),
        sa.PrimaryKeyConstraint("h3_index", name=op.f("pk_cells")),
    )
    op.create_index("ix_cells_centroid", "cells", ["centroid"], postgresql_using="gist")
    op.create_index(op.f("ix_cells_district"), "cells", ["district"])

    op.create_table(
        "forecasts",
        sa.Column("id", sa.Integer, nullable=False),
        sa.Column("district", sa.String(80), nullable=False),
        sa.Column("vehicle_class", sa.String(20), nullable=False),
        sa.Column("month", sa.Date, nullable=False),
        sa.Column("predicted", sa.Double, nullable=False),
        sa.Column("lower", sa.Double, nullable=False),
        sa.Column("upper", sa.Double, nullable=False),
        sa.Column("model_version", sa.String(40), nullable=False),
        sa.CheckConstraint(VEHICLE_CLASSES, name=op.f("ck_forecasts_vehicle_class_valid")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_forecasts")),
        sa.UniqueConstraint(
            "district",
            "vehicle_class",
            "month",
            "model_version",
            name=op.f("uq_forecasts_district_vehicle_class_month_model_version"),
        ),
    )


def downgrade() -> None:
    op.drop_table("forecasts")
    op.drop_table("cells")
    op.drop_table("ev_registrations")
