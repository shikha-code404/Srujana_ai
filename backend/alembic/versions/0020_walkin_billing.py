"""Walk-in model and charge target, and pilot deposit settlement."""

import sqlalchemy as sa

from alembic import op

revision = "0020"
down_revision = "0019"


def status_constraint(choices):
    op.drop_constraint(op.f("ck_payments_status_valid"), "payments", type_="check")
    op.create_check_constraint("status_valid", "payments", f"status IN ({choices})")


def upgrade():
    op.alter_column("walk_in_arrivals", "energy_kwh", nullable=True)
    for field in ("vehicle_id", "vehicle_model"):
        op.add_column("walk_in_arrivals", sa.Column(field, sa.String()))
    for field in ("duration_minutes", "current_soc", "target_soc"):
        op.add_column("walk_in_arrivals", sa.Column(field, sa.Integer()))
    op.add_column("payments", sa.Column("applied_amount", sa.Numeric(10, 2)))
    status_constraint("'held', 'refunded', 'kept', 'applied'")


def downgrade():
    # Refuse lossy downgrades when the old schema cannot represent saved data.
    op.alter_column("walk_in_arrivals", "energy_kwh", nullable=False)
    status_constraint("'held', 'refunded', 'kept'")
    op.drop_column("payments", "applied_amount")
    for field in ("duration_minutes", "current_soc", "target_soc", "vehicle_id", "vehicle_model"):
        op.drop_column("walk_in_arrivals", field)
