# EVConnect

EV charging platform, Pune pilot (PoC). Three modules share one backend:

1. **Analytics & infrastructure intelligence** - EV sales forecast, charger map, site recommendations.
2. **EV owner app** - find chargers, live availability, reserve slots, trip planning.
3. **Operator dashboard** - chargers, bookings, walk-ins, utilisation, revenue.

Chargers are simulated over OCPP in the PoC. The owner, operator and planner apps use the same booking and charger data. The planner forecasts and site inputs use sample data until the pilot data is loaded.

See the [implementation handoff](docs/implementation.md) for finished work, the UI and map redesign, and remaining PoC functionality. [Repository instructions for contributors and coding agents](docs/AGENTS.md) · [Design system and review checklist](docs/design-system.md).

## Prerequisites

- Docker Desktop (running)
- Python 3.11+ (3.12 recommended; `ml/` needs wheels for `prophet`/`geopandas`, so avoid very new Python there)
- Node.js 20+ and npm

## Run it (PowerShell)

```powershell
# 1. Setup (venv, deps, .env files, JWT secret). Re-run after pulling new dependencies.
.\scripts\setup.ps1

# 2. Start the backend and simulator using backend/.env
.\scripts\up.ps1

# 3. Check the backend
Invoke-RestMethod http://localhost:8000/api/v1/health

# 4. Frontend (runs locally, not in Docker)
cd frontend
npm run dev        # http://localhost:3000
```

The Supabase startup runs the backend and simulator without local PostgreSQL or Redis. The standard Docker development stack uses its own disposable services. The health endpoint reports `status: ok` when PostgreSQL is healthy and Redis is healthy or disabled. See [the Supabase setup](docs/supabase.md#run-locally-against-supabase).

## The web app

Open http://localhost:3000 and log in with a demo account below. You are sent to your role's area.

New drivers can open [Create account](http://localhost:3000/register) and use either a username or an email address. After signup, choose a two-wheeler or four-wheeler and search for the exact model and variant, use the dropdown, or enter an unlisted vehicle manually. Confirm the connectors, battery capacity and current full-charge range. The manufacturer's range is shown for reference. The odometer is optional.

Signing in again resumes unfinished vehicle setup. The vehicle is saved when you select **Finish setup**. Use **My vehicle** to make changes later. Existing installations need database migration `0016` before running this version.

| Page | What it does |
| --- | --- |
| `/owner` | find stations near a typed Pune place (default Shivajinagar) or along Pune → Mumbai, with connector and minimum power filters in the list or map |
| `/owner/stations/{id}` | live chargers; book a slot, get a QR code, or see the suggested alternative |
| `/owner/bookings` | status, cancel, "Simulate QR scan" (check-in opens 15 minutes before the slot) |
| `/owner/trip` | Plan a departure in IST, compare available road routes and see up to three ranked first stops with arrival times and a 15% battery reserve. Coverage extends 30 km from central Pune and 20 km along either side of the approximate Pune–Mumbai corridor. |
| `/operator` | KPIs, live charger timeline, charger onboarding, walk-in queue and measured waits, fault and repair, unmet requests, expansion alert, hourly charts |
| `/planner` | map with demand and site-opportunity layers, station and candidate pins with summaries and full details, charger filters, registration forecasts, and site rankings that update with unmet demand |

**Try the live update:** log in as `meera@demo` in one browser, choose Lonavala, then log in as `rahul@demo` in another (or a private window) and book Lonavala. The booking appears on Meera's timeline without refreshing. To see a refusal, also book the same time as `imran@demo`, then as `sneha@demo`.

Open the planner as `arjun@demo` in a separate session. With the sample data, Talegaon starts first. After two refused CCS2 requests at Lonavala, Lonavala moves to first without a page refresh.

### How the frontend talks to the backend

- Login goes through a Next.js route handler that keeps the JWT in an httpOnly cookie. Browser calls go to `/api/backend/...`, and the Next.js server adds the token.
- The live feed is a direct WebSocket to port 8000 on the same host (override with `NEXT_PUBLIC_WS_URL`). From a phone on your network, ports 3000 and 8000 must both be reachable.
- API types are generated, never hand-written. After changing the backend API:

```powershell
cd backend; .\.venv\Scripts\python -m app.export_openapi
cd ..\frontend; npm run api:types
```

### Browser test and screenshots

Needs the stack up on a **freshly seeded** database (`docker compose down -v` first) and the frontend running.

```powershell
cd frontend
$env:PW_CHANNEL="msedge"   # use the installed Edge; or run: npx playwright install chromium
npm run e2e                # screenshots at 380 px and 1280 px land in frontend\screenshots\
```

CI runs the same test against the full stack with the runner's Chrome and attaches the screenshots to the run as `screenshots-and-traces`.

## Sample data
The fictional pilot has 40 stations across Pune and the Pune–Mumbai corridor. Twelve new Pune sites have LECCS bays configured for compatible Ather and Hero VIDA scooters. Corridor sites offer comparable CCS2 bays at different tariffs.

```powershell
docker compose exec backend python -m app.seed   # safe to run repeatedly
docker compose exec backend python -m app.seed --timetable
```

Run `--timetable` on a demo database to load simulated bookings from December 1–19, 2026, in IST. Use `--start YYYY-MM-DD --end YYYY-MM-DD` for a different inclusive window. The new stations get completed sessions for past slots and reservations for future slots. Existing bookings and charger tariffs are preserved on reruns. The seed refuses to run in production.

In Trip Planner, try Shivajinagar to Mumbai with a compatible CCS2 vehicle and a confirmed battery capacity and charge limit. Compare Kamshet’s ₹18/kWh bays with Lonavala’s ₹22/kWh bays when both are reachable. Changing departure time can change the expected wait when the timetable has future reservations.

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
| `POST /auth/register` | Name, password and either username or email. Returns a JWT. Clients can include a vehicle to complete both steps together. |
| `POST /auth/login` | JSON `{email, password}` or `{username, password}`, returns a 60-minute JWT |
| `POST /auth/vehicles` | Save the active vehicle and complete driver setup |
| `GET /auth/me` | the logged-in user |
| `GET /rules` | booking limits and the server's current time |
| `GET /operator/stations` | operator only: own stations |
| `GET /operator/stations/{id}/dashboard` | operator only: today's KPIs, timeline, hourly figures, unmet requests, expansion alert |
| `POST /operator/stations/{id}/chargers` | operator only: add a charger with connector, power and tariff |
| `POST /operator/stations/{id}/walk-in-arrivals` | operator only: record when a walk-in joined the queue |
| `GET /analytics/registrations` | planner and admin: monthly registration history, 24-month forecast with ranges, and 2025 forecast backtest |
| `GET /analytics/recommendations` | planner and admin: ranked H3 cells with their score breakdown, demand window, capacity, utilisation and payback assumptions |
| `GET /analytics/stations` | planner and admin: stations with their chargers, live status and the candidate cell they count towards |

With `connector`, only stations that have it are listed, and both charger counts cover that connector only. Interactive docs: http://localhost:8000/docs

```powershell
$body = @{ email = "meera@demo"; password = "demo1234" } | ConvertTo-Json
$t = (Invoke-RestMethod -Method Post http://localhost:8000/api/v1/auth/login -ContentType application/json -Body $body).access_token
Invoke-RestMethod http://localhost:8000/api/v1/auth/me -Headers @{ Authorization = "Bearer $t" }
```

## Booking, chargers and live status

| Who | Request | Does |
| --- | --- | --- |
| driver | `POST /api/v1/reservations` `{station_id, connector, slot_start}` | 201 with a booking, or 200 `{unmet: true, alternative}` |
| driver | `GET /api/v1/reservations/me` | own bookings |
| driver | `POST /api/v1/reservations/{id}/cancel` | cancel |
| driver | `POST /api/v1/reservations/{id}/check-in` `{qr_token}` | start charging |
| operator (own stations) | `POST /api/v1/operator/stations/{id}/walk-ins` `{energy_kwh, connector}` | walk-in, with a reason for each rejected charger |
| operator (own stations) | `POST /api/v1/operator/stations/{id}/walk-in-arrivals/{arrival_id}/start` or `/dismiss` | start a queued walk-in when it fits before the next booking, or record that the driver left |
| operator (own stations) | `POST /api/v1/operator/chargers/{id}/fault` and `/repair` | fault handling |
| anyone | `ws /ws/live?station_id=` | live status, booking, session and unmet events (no personal data) |
| charger | `ws /ocpp/{ocpp_id}` | OCPP 1.6J |

`slot_start` needs a time zone, e.g. `2026-12-03T15:30:00+05:30`.

### Booking rules (`backend/app/core/rules.py`)

30-minute slots starting on any quarter hour, bookable 15 minutes to 2 hours ahead. The ₹75 pilot deposit is credited to the final charging bill. Unused credit is returned in the simulated ledger. The existing early-cancellation refund and late-cancellation or expiry rules still apply. 10-minute grace period; check-in opens 15 minutes early. A walk-in uses a duration or an estimated energy target and must fit with five minutes to spare before the next booking. All business code reads time from `app/core/clock.py`.

### Demo scenario and simulator

```powershell
.\scripts\demo.ps1                      # Rahul books, walk-in fits, Sneha and Imran are offered Kamshet
docker compose logs -f simulator
$env:SIM_WALKIN_RATE="0.01"; $env:SIM_FAULT_RATE="0.001"; docker compose up -d simulator
```

`SIM_SPEED` (default 60) multiplies how fast energy flows; `SIM_SEED` makes random walk-ins and faults repeatable per charger.

### Limits of the PoC

- Run a single backend process: the scheduler and charger connections are in memory.
- `/ocpp` and `/ws/live` have no authentication; do not expose them publicly.
- Razorpay is test mode only (non-`rzp_test_` keys are refused). Without a checkout page an order is never paid.

### Common commands

```powershell
.\scripts\test.ps1                                   # ruff + pytest + eslint + next build
cd frontend; npm run typecheck                      # TypeScript check
docker compose up -d db redis                        # backend tests need these running
docker compose logs -f backend                       # backend logs
docker compose exec backend alembic upgrade head     # apply migrations (also automatic on start)
docker compose exec backend alembic revision -m "msg" # new migration
docker compose down                                  # stop (add -v to wipe the DB)
cd backend; .\.venv\Scripts\ruff format .            # format Python
cd frontend; npm run format                          # format frontend
```

### Optional packages

```powershell
cd ml; python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt
# Simulator outside Docker (backend running; SIM_TOKEN is in simulator\.env)
cd simulator; python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt
$env:SIM_TOKEN=((Get-Content .env | Select-String '^SIM_TOKEN=') -replace '^SIM_TOKEN='); .\.venv\Scripts\python charger_sim.py
```

## Folder map

```
backend/     FastAPI app (app/api/v1, core, db, models, schemas, services, websockets), alembic, tests
frontend/    Next.js App Router + Tailwind + shadcn/ui (owner, operator, planner pages), lib/api (generated types), e2e
ml/          notebooks + src (forecast, scoring, backtest) - empty for now
simulator/   OCPP 1.6J charger simulator (one per seeded charger)
data/        raw/ and processed/ (gitignored, .gitkeep only)
docs/        PRD, implementation handoff, agent instructions, demo and deployment notes
scripts/     PowerShell helpers (setup, up, demo, test)
```

Config is env-only: `backend/.env.example` (`ENV`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGINS`, `JWT_SECRET`, `SIM_TOKEN`, `RAZORPAY_KEY_ID/SECRET`, `TOMTOM_API_KEY`, `TOMTOM_DAILY_SOFT_LIMIT`, `TEST_DATABASE_URL`), `simulator/.env.example` (`SIM_TOKEN`) and `frontend/.env.example` (`BACKEND_URL`, `NEXT_PUBLIC_WS_URL`).

`TOMTOM_API_KEY` (backend only, never sent to the browser) enables live-traffic trip ETAs through TomTom Orbis Routing v2. Results are cached for five minutes (in Redis when `REDIS_URL` is set) and calls stop for the day after `TOMTOM_DAILY_SOFT_LIMIT` (default 2000). Without a key, or when TomTom fails, ETAs use the driver's average speed.

The same key enables submitted landmark, street and address searches in the owner dashboard across the Pune and Pune–Mumbai pilot area. The search uses the TomTom request limit and sends only the submitted text. Without a key, neighbourhood shortcuts and bundled landmark searches such as Shaniwar Wada still work.

## Planner data and deployment

- Normalize monthly EV-only counts from the [VAHAN public report](https://analytics.parivahan.gov.in/analytics/vahanpublicreport) to a UTF-8 CSV with `state,district,rto_code,month,vehicle_class,count`. Use `Maharashtra,Pune` and separate rows for `MH12` and `MH14`, or use `MH12+MH14` for a report combining exactly those two offices. Each imported class needs coverage for every month of 2023–2025. Include only completed months. From `backend/` run `python -m app.import_registrations <csv> --check` before applying the same command without `--check`. The planner uses the freshest complete source per class, preferring individual RTO counts when coverage ends in the same month.
- Validate the site picks with a separate set of geocoded chargers with confirmed 2025 opening dates. The [Bureau of Energy Efficiency inventory](https://beeindia.gov.in/show_content.php?lang=1&level=2&lid=67&ls_id=345) includes a 2025 snapshot. Opening dates still need to be verified before calculating the share captured by the model's top picks.
- The forecast uses the median year-over-year monthly change, preserving the last year's monthly pattern. Its range uses historical variation in those changes. The illustrative payback assumes ₹12 lakh per 60 kW bay, ₹7/kWh net margin and 90–180 kWh/day sold per bay. The planner uses measured walk-in time from arrival to session start when available and shows booked-session start delay separately. Traffic and accessibility are sample inputs.
- See [Pune PoC presentation](docs/presentation.md) for the demo sequence and historical backtest inputs, and [Supabase and private pilot deployment](docs/supabase.md) for the runtime requirements.
