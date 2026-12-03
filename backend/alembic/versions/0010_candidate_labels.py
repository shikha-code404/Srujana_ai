"""Add candidate labels and accessibility inputs.

Revision ID: 0010
Revises: 0009
"""

import sqlalchemy as sa

from alembic import op

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("cells", sa.Column("label", sa.String(120)))
    op.add_column("cells", sa.Column("access_index", sa.Double()))


def downgrade() -> None:
    op.drop_column("cells", "access_index")
    op.drop_column("cells", "label")
