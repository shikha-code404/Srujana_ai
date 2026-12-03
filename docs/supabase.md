# EVConnect database and private pilot deployment

The pilot database is the [Srujana project in Atharva Project](https://supabase.com/dashboard/project/rufqoczfokqgltznzwwp), in **Northeast Asia (Tokyo)**, `ap-northeast-1`. FastAPI connects to PostgreSQL using SQLAlchemy and handles login and role checks. Supabase provides PostgreSQL and PostGIS. The API, Redis, frontend and OCPP simulator each still need a runtime.

The hosted database is at Alembic revision `0012` and contains the pilot stations, chargers, candidates, six demo accounts and the verified MH12/MH14 electric motor-car series. The FastAPI runtime connects as `evconnect_runtime`, a scoped login for application queries and operational writes. Imports, provisioning and schema changes use separate administrative access.

## Run locally against Supabase

Use the provisioned connection as `DATABASE_URL` in the ignored `backend/.env`. The connection uses TLS with hostname verification and the Supabase CA certificate. Keep the CA file at the path specified by `sslrootcert` and keep the connection string in backend secrets. Set `ENV=pilot` and omit `REDIS_URL` to deliver live events inside the pilot's single FastAPI process.

Run `scripts/up.ps1` from the repository root. It detects the Supabase database URL and starts the API and simulator without starting local PostgreSQL or Redis. The frontend runs separately with `npm run dev` from `frontend/` and sends requests to the configured `BACKEND_URL`. The health endpoint should report database health `ok` and Redis `disabled` in this configuration.

## Deploy the private pilot

1. Disable the Supabase Data API in project settings for a dedicated database. The migration enables row-level security on the app tables and revokes Data API role grants on app tables and sequences. Keep the database connection strings in backend secrets only.
2. In **Connect**, choose the direct connection for an IPv6-capable host or the shared **Session pooler** on port `5432` for IPv4. Use the scoped runtime role and follow the dashboard's username format for the selected connection method. Change `postgresql://` to `postgresql+psycopg://`, URL-encode the password and add `sslmode=verify-full` and `sslrootcert` with the Supabase CA path on that host. Provide the migration owner's separate connection as `MIGRATION_DATABASE_URL` for Alembic.
3. Set `ENV=pilot`, `DATABASE_URL`, `CORS_ORIGINS`, a new `JWT_SECRET`, and a separate shared `SIM_TOKEN` in the backend environment. Leave `REDIS_URL` unset to use the in-process live feed, or supply a Redis connection to use Redis for the live feed. Set the matching `SIM_TOKEN`, `BACKEND_HTTP` and `BACKEND_WS` for the simulator. Set `BACKEND_URL` for the Next.js server and build with `NEXT_PUBLIC_WS_URL` set to the protected `wss://` origin. The frontend appends `/ws/live`. Leave Razorpay credentials empty for mock payments.
4. From `backend/`, with the migration owner's credentials loaded, run Alembic before starting the API. Alembic installs PostGIS and `btree_gist` and creates the reservation exclusion constraint. Run the optional seed with the owner's connection as `DATABASE_URL` only in an access-controlled, disposable demo environment because it creates shared demo logins.

   ```powershell
   .\.venv\Scripts\alembic upgrade head
   .\.venv\Scripts\alembic check
   .\.venv\Scripts\python -m app.seed
   ```

5. Run one FastAPI process so the scheduler and OCPP state share memory. Put the frontend and the browser-facing live WebSocket behind authenticated access. Restrict `/ocpp` to the simulator over private networking. The local Compose setup supplies its own database URL and automatically loads demo data. For the hosted pilot, run `uvicorn app.main:app --host 0.0.0.0 --port 8000` with the managed connection and secrets. Use that command as the override if deploying the existing backend image.
6. Verify `/api/v1/health` reports healthy PostgreSQL and PostGIS, plus healthy Redis if configured. Check that all chargers connect, then run the full browser story against a freshly seeded disposable pilot database. Keep GitHub CI on its own disposable PostGIS and Redis containers.

[Supabase region list](https://supabase.com/docs/guides/platform/regions) · [PostgreSQL connection options](https://supabase.com/docs/guides/database/connecting-to-postgres) · [Data API settings](https://supabase.com/docs/guides/api/securing-your-api)
