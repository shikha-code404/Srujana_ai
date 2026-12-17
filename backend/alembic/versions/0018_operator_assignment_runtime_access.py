"""Allow the scoped API role to read operator station assignments."""

from alembic import op

revision = "0018"
down_revision = "0017"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        DO $migration$
        BEGIN
            IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'evconnect_runtime') THEN
                GRANT SELECT ON public.operator_station_assignments TO evconnect_runtime;
                IF NOT EXISTS (
                    SELECT FROM pg_policies
                    WHERE schemaname = 'public' AND tablename = 'operator_station_assignments'
                    AND policyname = 'runtime_operator_assignment_read'
                ) THEN
                    CREATE POLICY runtime_operator_assignment_read
                    ON public.operator_station_assignments FOR SELECT TO evconnect_runtime
                    USING (true);
                END IF;
            END IF;
        END
        $migration$;
    """)


def downgrade() -> None:
    op.execute("""
        DROP POLICY IF EXISTS runtime_operator_assignment_read
        ON public.operator_station_assignments;
        DO $migration$
        BEGIN
            IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'evconnect_runtime') THEN
                REVOKE SELECT ON public.operator_station_assignments FROM evconnect_runtime;
            END IF;
        END
        $migration$;
    """)
