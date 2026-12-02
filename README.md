# EVConnect

EV charging platform, Pune pilot (PoC). Three modules share one backend:

1. **Analytics & infrastructure intelligence** - EV sales forecast, charger map, site recommendations.
2. **EV owner app** - find chargers, live availability, reserve slots, trip planning.
3. **Operator dashboard** - chargers, bookings, walk-ins, utilisation, revenue.

Chargers are simulated over OCPP in the PoC. **Stage 1 (this repo state) is setup only**: a running skeleton, no business logic.

## Prerequisites

- Docker Desktop (running)
- Python 3.11+ (3.12 recommended; `ml/` needs wheels for `prophet`/`geopandas`, so avoid very new Python there)
- Node.js 20+ and npm

## Run it (PowerShell)

```powershell
# 1. One-time setup (venv, deps, .env files)
.\scripts\setup.ps1

# 2. Start Postgres/PostGIS, Redis, backend (hot reload) and apply migrations
.\scripts\up.ps1

# 3. Check the backend
Invoke-RestMethod http://localhost:8000/api/v1/health

# 4. Frontend (runs locally, not in Docker)
cd frontend
npm run dev        # http://localhost:3000
```

Expected health response: `{"status":"ok","db":"ok","postgis":"3.4 ...","redis":"ok"}`.
If a dependency is down, `status` is `degraded` and that field is `error`.

### Common commands

```powershell
.\scripts\test.ps1                                   # ruff + pytest + eslint + next build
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

Config is env-only: `backend/.env.example` (`ENV`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGINS`) and `frontend/.env.example` (`NEXT_PUBLIC_API_URL`).

## Next stages

- **Stage 2** - database models + seed data
- **Stage 3** - booking engine + charger simulator
- **Stage 4** - owner app + operator dashboard
- **Stage 5** - analytics, forecast and feedback loop