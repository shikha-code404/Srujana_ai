"""sessions, unmet requests and payments

Revision ID: 0005
Revises: 0004
"""

from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None



def _id() -> sa.Column:
    return sa.Column("id", sa.Integer, nullable=False)


def _created_at() -> sa.Column:
    return sa.Column(
        "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
    )


def _fk(table: str, column: str, target: str) -> sa.ForeignKeyConstraint:
    return sa.ForeignKeyConstraint(
        [column], [f"{target}.id"], name=op.f(f"fk_{table}_{column}_{target}")
    )


def _check(table: str, name: str, sql: str) -> sa.CheckConstraint:
    return sa.CheckConstraint(sql, name=op.f(f"ck_{table}_{name}"))


def upgrade() -> None:
    t = "sessions"
    op.create_table(
        t,
        _id(),
        sa.Column("charger_id", sa.Integer, nullable=False),
        sa.Column("reservation_id", sa.Integer, nullable=True),
        sa.Column("user_id", sa.Integer, nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("energy_kwh", sa.Double, server_default=sa.text("0"), nullable=False),
        sa.Column("revenue", sa.Numeric(10, 2), server_default=sa.text("0"), nullable=False),
        sa.Column("is_walk_in", sa.Boolean, server_default=sa.false(), nullable=False),
        _check(t, "ends_after_start", "ended_at IS NULL OR ended_at >= started_at"),
        _check(t, "walk_in_matches", "is_walk_in = (reservation_id IS NULL)"),
        _check(t, "energy_not_negative", "energy_kwh >= 0"),
        _check(t, "revenue_not_negative", "revenue >= 0"),
        _fk(t, "charger_id", "chargers"),
        _fk(t, "reservation_id", "reservations"),
        _fk(t, "user_id", "users"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_sessions")),
    )
    op.create_index("ix_sessions_charger_id_started_at", t, ["charger_id", "started_at"])
    op.create_index(op.f("ix_sessions_reservation_id"), t, ["reservation_id"])
    op.create_index(op.f("ix_sessions_user_id"), t, ["user_id"])

    t = "unmet_requests"
    op.create_table(
        t,
        _id(),
        sa.Column("station_id", sa.Integer, nullable=False),
        sa.Column("user_id", sa.Integer, nullable=False),
        sa.Column("requested_slot", postgresql.TSTZRANGE, nullable=False),
        sa.Column("connector", sa.String(20), nullable=False),
        sa.Column("reason", sa.String(20), nullable=False),
        sa.Column("suggested_station_id", sa.Integer, nullable=True),
        _created_at(),
        _check(t, "connector_valid", "connector IN ('CCS2', 'Type 2', 'CHAdeMO')"),
        _check(t, "reason_valid", "reason IN ('all_full', 'none_compatible', 'charger_faulty')"),
        _fk(t, "station_id", "stations"),
        _fk(t, "user_id", "users"),
        sa.ForeignKeyConstraint(
            ["suggested_station_id"],
            ["stations.id"],
            name=op.f("fk_unmet_requests_suggested_station_id_stations"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_unmet_requests")),
    )
    op.create_index("ix_unmet_requests_station_id_created_at", t, ["station_id", "created_at"])
    op.create_index(op.f("ix_unmet_requests_user_id"), t, ["user_id"])

    t = "payments"
    op.create_table(
        t,
        _id(),
        sa.Column("reservation_id", sa.Integer, nullable=False),
        sa.Column("provider", sa.String(20), nullable=False),
        sa.Column("provider_ref", sa.String(120), nullable=True),
        sa.Column("amount", sa.Numeric(10, 2), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        _created_at(),
        _check(t, "provider_valid", "provider IN ('mock', 'razorpay')"),
        _check(t, "status_valid", "status IN ('held', 'refunded', 'kept')"),
        _check(t, "amount_not_negative", "amount >= 0"),
        _fk(t, "reservation_id", "reservations"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_payments")),
    )
    op.create_index(op.f("ix_payments_reservation_id"), t, ["reservation_id"])


def downgrade() -> None:
    op.drop_table("payments")
    op.drop_table("unmet_requests")
    op.drop_table("sessions")
