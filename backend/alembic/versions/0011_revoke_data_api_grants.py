"""Remove Data API grants from the backend's tables and sequences.

Revision ID: 0011
Revises: 0010
"""

from alembic import op

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("""
        DO $migration$
        DECLARE
            app_table text;
            api_role text;
            app_sequence text;
        BEGIN
            FOREACH app_table IN ARRAY ARRAY[
                'alembic_version', 'cells', 'charger_status_events', 'chargers',
                'ev_registrations', 'forecasts', 'operator_users', 'operators',
                'payments', 'reservations', 'sessions', 'stations', 'unmet_requests', 'users'
            ] LOOP
                SELECT pg_get_serial_sequence(format('public.%I', app_table), 'id')
                INTO app_sequence FROM pg_attribute
                WHERE attrelid = format('public.%I', app_table)::regclass
                      AND attname = 'id' AND NOT attisdropped;
                EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC', app_table);
                IF app_sequence IS NOT NULL THEN
                    EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM PUBLIC', app_sequence);
                END IF;
                FOR api_role IN
                    SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role')
                LOOP
                    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM %I', app_table, api_role);
                    IF app_sequence IS NOT NULL THEN
                        EXECUTE format('REVOKE ALL ON SEQUENCE %s FROM %I', app_sequence, api_role);
                    END IF;
                END LOOP;
            END LOOP;
        END
        $migration$
    """)


def downgrade() -> None:
    # A downgrade cannot infer earlier grants. Keep the private tables private.
    pass
