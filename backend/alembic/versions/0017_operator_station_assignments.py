"""Scope operator logins to a single explicitly assigned station."""

import sqlalchemy as sa

from alembic import op

revision = "0017"
down_revision = "0016"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "operator_station_assignments",
        sa.Column(
            "user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
        ),
        sa.Column(
            "station_id",
            sa.Integer(),
            sa.ForeignKey("stations.id", ondelete="CASCADE"),
            nullable=False,
        ),
    )
    op.create_index(
        "ix_operator_station_assignments_station_id", "operator_station_assignments", ["station_id"]
    )
    op.execute("ALTER TABLE operator_station_assignments ENABLE ROW LEVEL SECURITY")
    op.execute("""
        REVOKE ALL ON TABLE operator_station_assignments FROM PUBLIC;
        DO $migration$
        DECLARE api_role text;
        BEGIN
            FOR api_role IN SELECT rolname FROM pg_roles
                WHERE rolname IN ('anon', 'authenticated', 'service_role')
            LOOP
                EXECUTE format(
                    'REVOKE ALL ON TABLE operator_station_assignments FROM %I', api_role
                );
            END LOOP;
        END
        $migration$;
    """)
    op.execute("""
        INSERT INTO operator_station_assignments (user_id, station_id)
        SELECT u.id, min(s.id)
        FROM users u JOIN operator_users ou ON ou.user_id = u.id
        JOIN stations s ON s.operator_id = ou.operator_id AND s.is_active
        WHERE u.role = 'operator'
        GROUP BY u.id
        HAVING count(*) = 1
    """)
    op.execute("""
        INSERT INTO operator_station_assignments (user_id, station_id)
        SELECT u.id, s.id
        FROM users u JOIN operator_users ou ON ou.user_id = u.id
        JOIN stations s ON s.operator_id = ou.operator_id
        WHERE u.role = 'operator' AND u.email = 'meera@demo'
          AND s.name = 'Lonavala food plaza'
        ON CONFLICT (user_id) DO NOTHING
    """)


def downgrade() -> None:
    op.drop_table("operator_station_assignments")
