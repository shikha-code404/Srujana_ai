"""Allow a username instead of email and remember unfinished driver setup."""

import sqlalchemy as sa

from alembic import op

revision = "0016"
down_revision = "0015"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("username", sa.String(32)))
    op.create_unique_constraint("uq_users_username", "users", ["username"])
    op.alter_column("users", "email", nullable=True)
    op.create_check_constraint("one_login", "users", "(email IS NULL) <> (username IS NULL)")
    # Existing accounts, including the pilot drivers without profiles, keep their access.
    op.add_column(
        "users", sa.Column("needs_vehicle", sa.Boolean, nullable=False, server_default="false")
    )


def downgrade() -> None:
    if op.get_bind().scalar(sa.text("SELECT EXISTS (SELECT 1 FROM users WHERE email IS NULL)")):
        raise RuntimeError("Assign emails to username accounts before downgrading")
    op.drop_column("users", "needs_vehicle")
    op.drop_constraint(op.f("ck_users_one_login"), "users", type_="check")
    op.alter_column("users", "email", nullable=False)
    op.drop_column("users", "username")
