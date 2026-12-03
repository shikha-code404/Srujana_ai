"""Keep application tables behind the FastAPI role checks.

Revision ID: 0009
Revises: 0008
"""

from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None

TABLES = (
    "alembic_version",
    "cells",
    "charger_status_events",
    "chargers",
    "ev_registrations",
    "forecasts",
    "operator_users",
    "operators",
    "payments",
    "reservations",
    "sessions",
    "stations",
    "unmet_requests",
    "users",
)


def upgrade() -> None:
    for table in TABLES:
        op.execute(f"ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY")


def downgrade() -> None:
    for table in TABLES:
        op.execute(f"ALTER TABLE public.{table} DISABLE ROW LEVEL SECURITY")
