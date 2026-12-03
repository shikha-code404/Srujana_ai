# EVConnect database and private pilot deployment

The pilot database is the [Srujana project in Atharva Project](https://supabase.com/dashboard/project/rufqoczfokqgltznzwwp), in **Northeast Asia (Tokyo)**, `ap-northeast-1`. FastAPI connects to PostgreSQL using SQLAlchemy and handles login and role checks. Supabase provides PostgreSQL and PostGIS. The API, Redis, frontend and OCPP simulator each still need a runtime.

The hosted database is at Alembic revision `0012` and contains sample operators, stations, chargers, registrations and candidate cells. It has no seeded user accounts or booking activity. A new database in another region can use the same Alembic chain.

1. Disable the Supabase Data API in project settings for a dedicated database. The migration enables row-level security on the app tables and revokes Data API role grants on app tables and sequences. Keep the database connection strings in backend secrets only.
2. In **Connect**, use the direct connection for an IPv6-capable host, or the shared **Session pooler** on port `5432` for IPv4. Copy its username and host exactly. In the copied URI, change `postgresql://` to `postgresql+psycopg://`, URL-encode the password component and append `?sslmode=require` (or `&sslmode=require` if it already has parameters). Use the host's verified TLS configuration for an internet deployment. `MIGRATION_DATABASE_URL` can override `DATABASE_URL` for the Alembic command. Use the migration owner for the initial private pilot so it can access its RLS-enabled tables. Split ownership and runtime privileges before a production rollout.
3. Set `ENV=pilot`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGINS`, a new `JWT_SECRET`, and a separate shared `SIM_TOKEN` in the backend environment. Set the matching `SIM_TOKEN`, `BACKEND_HTTP` and `BACKEND_WS` for the simulator. Set `BACKEND_URL` for the Next.js server and build with `NEXT_PUBLIC_WS_URL` set to the protected `wss://` origin. The frontend appends `/ws/live`. Leave Razorpay credentials empty for mock payments.
4. From `backend/`, with the deployment environment loaded, run Alembic before starting the API. Alembic installs PostGIS and `btree_gist` and creates the reservation exclusion constraint. Run the optional seed only in an access-controlled, disposable demo environment because it creates shared demo logins.

   ```powershell
   .\.venv\Scripts\alembic upgrade head
   .\.venv\Scripts\alembic check
   .\.venv\Scripts\python -m app.seed
   ```

5. Run one FastAPI process so the scheduler and OCPP state share memory. Put the frontend and the browser-facing live WebSocket behind authenticated access. Restrict `/ocpp` to the simulator over private networking. The local Compose setup supplies its own database URL and automatically loads demo data. For the hosted pilot, run `uvicorn app.main:app --host 0.0.0.0 --port 8000` with the managed connection and secrets. Use that command as the override if deploying the existing backend image.
6. Verify `/api/v1/health` reports healthy PostgreSQL, PostGIS and Redis. Check that all chargers connect, then run the full browser story against a freshly seeded disposable pilot database. Keep GitHub CI on its own disposable PostGIS and Redis containers.

[Supabase region list](https://supabase.com/docs/guides/platform/regions) · [PostgreSQL connection options](https://supabase.com/docs/guides/database/connecting-to-postgres) · [Data API settings](https://supabase.com/docs/guides/api/securing-your-api)
