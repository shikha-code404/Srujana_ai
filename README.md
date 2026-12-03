# EVConnect

EV charging platform, Pune pilot (PoC). Three modules share one backend:

1. **Analytics & infrastructure intelligence** - EV sales forecast, charger map, site recommendations.
2. **EV owner app** - find chargers, live availability, reserve slots, trip planning.
3. **Operator dashboard** - chargers, bookings, walk-ins, utilisation, revenue.

Chargers are simulated over OCPP in the PoC. **Current state: Stage 2** - data model, sample data, read-only APIs and login. No booking logic yet.

## Prerequisites

- Docker Desktop (running)
- Python 3.11+ (3.12 recommended; `ml/` needs wheels for `prophet`/`geopandas`, so avoid very new Python there)
- Node.js 20+ and npm

## Run it (PowerShell)

```powershell
# 1. Setup (venv, deps, .env files, JWT secret). Re-run after pulling new dependencies.
.\scripts\setup.ps1

# 2. Start Postgres/PostGIS, Redis, backend (hot reload), apply migrations, load sample data
.\scripts\up.ps1

# 3. Check the backend
Invoke-RestMethod http://localhost:8000/api/v1/health

# 4. Frontend (runs locally, not in Docker)
cd frontend
npm run dev        # http://localhost:3000
```

Expected health response: `{"status":"ok","db":"ok","postgis":"3.4 ...","redis":"ok"}`.
If a dependency is down, `status` is `degraded` and that field is `error`.

## Sample data

**All seeded data is sample data.** Stations, operators, users, prices and coordinates are made up or approximate; none of it describes real chargers or people. It holds 6 corridor stations (Pune to Panvel, chargers copied from the PoC page), 18 Pune city stations and 2 operators.

```powershell
docker compose exec backend python -m app.seed   # safe to run repeatedly
```

The seed only inserts missing rows, so re-running it does not overwrite changes. It refuses to run when `ENV=prod`.

### Demo logins (password `demo1234`)

| Email | Role |
| --- | --- |
| rahul@demo, sneha@demo, imran@demo | driver |
| meera@demo | operator (runs the corridor stations, including Lonavala) |
| arjun@demo | planner |
| admin@demo | admin |

## API (`/api/v1`)

| Request | Returns |
| --- | --- |
| `GET /stations?near=18.52,73.85&radius_km=10&connector=CCS2` | stations nearest first, with distance and free charger count |
| `GET /stations?corridor=pune-mumbai` | corridor stations in km order |
| `GET /stations/{id}` | station with its chargers |
| `GET /chargers/{id}` | one charger |
| `POST /auth/login` | JSON `{email, password}`, returns a 60-minute JWT |
| `GET /auth/me` | the logged-in user |

With `connector`, only stations that have it are listed, and both charger counts cover that connector only. Interactive docs: http://localhost:8000/docs

```powershell
$body = @{ email = "meera@demo"; password = "demo1234" } | ConvertTo-Json
$t = (Invoke-RestMethod -Method Post http://localhost:8000/api/v1/auth/login -ContentType application/json -Body $body).access_token
Invoke-RestMethod http://localhost:8000/api/v1/auth/me -Headers @{ Authorization = "Bearer $t" }
```

### Common commands

```powershell
.\scripts\test.ps1                                   # ruff + pytest + eslint + next build
docker compose up -d db                              # backend tests need Postgres running
docker compose logs -f backend                       # backend logs
docker compose exec backend alembic upgrade head     # apply migrations
docker compose exec backend alembic revision -m "msg" # new migration
docker compose down                                  # stop (add -v to wipe the DB)
cd backend; .\.venv\Scripts\ruff format .            # format Python
cd frontend; npm run format                          # format frontend
```

### Optional packages

```powershell
cd ml; python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt
cd simulator; python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt; python charger_sim.py
```

## Folder map

```
backend/     FastAPI app (app/api/v1, core, db, models, schemas, services, websockets), alembic, tests
frontend/    Next.js App Router + Tailwind + react-leaflet (owner, operator, planner pages)
ml/          notebooks + src (forecast, scoring, backtest) - empty for now
simulator/   OCPP charger simulator stub
data/        raw/ and processed/ (gitignored, .gitkeep only)
docs/        PRD notes
scripts/     PowerShell helpers (setup, up, test)
```

Config is env-only: `backend/.env.example` (`ENV`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGINS`, `JWT_SECRET`, `TEST_DATABASE_URL`) and `frontend/.env.example` (`NEXT_PUBLIC_API_URL`).

## Next stages

- ~~**Stage 2** - database models, seed data, read APIs, auth~~ (done)
- **Stage 3** - booking engine + charger simulator
- **Stage 4** - owner app + operator dashboard
- **Stage 5** - analytics, forecast and feedback loop