# EVConnect

EVConnect is a Pune and Pune–Mumbai corridor pilot. Its main workflow connects driver bookings, the operator dashboard, and infrastructure planning. Unmet bookings, utilisation, and measured walk-in waits feed the planner's site recommendations.

Read [implementation.md](implementation.md) for the current status, teammate assignments, and acceptance criteria. Use [PRD.md](PRD.md) for the original product requirements and [presentation.md](presentation.md) to rehearse the PoC.

## Interface work

Follow the [design system and review checklist](design-system.md). Record which routes, screen sizes, interaction states and build modes you checked. Distinguish browser checks with mocked responses from a complete workflow against the API. Update [presentation.md](presentation.md) when a presenter action changes.

## Repository layout

- `backend/` contains the FastAPI API, SQLAlchemy models, booking and planner services, Alembic migrations, and pytest tests. Application forecasting and site scoring live in `backend/app/services/`.
- `frontend/` contains the Next.js App Router app, the owner, operator, and planner views, generated API types, and Playwright tests. Follow [frontend/AGENTS.md](../frontend/AGENTS.md) for Next.js-specific instructions.
- `simulator/` contains the OCPP 1.6J charger simulator. `scripts/` contains PowerShell setup, startup, test, and rehearsal commands.
- [README.md](../README.md) covers development and API usage. [supabase.md](supabase.md) covers the hosted database and private deployment.

## Local development

CI uses Python 3.12 and Node.js 22. The configured pilot uses Supabase PostGIS, and `scripts/up.ps1` runs FastAPI and the simulator directly on Windows. A local database URL selects the Docker Compose development stack. Next.js runs separately.

```powershell
# From the repository root
.\scripts\setup.ps1
.\scripts\up.ps1
Invoke-RestMethod http://localhost:8000/api/v1/health

# In a separate terminal, from the repository root
Set-Location frontend
npm run dev
```

The frontend defaults to port `3000` and the API to port `8000`. If PostGIS or Redis already runs locally on different ports, use the existing environment configuration. Keep secrets in the ignored `backend/.env`, `simulator/.env`, and `frontend/.env.local` files. The backend and simulator share `SIM_TOKEN`. `BACKEND_URL` is server-side, while `NEXT_PUBLIC_WS_URL` is a browser-facing WebSocket origin included in the frontend build.

## Application rules

- Keep reservation checks, roles, and station ownership in FastAPI. The Next.js proxy forwards the JWT from an HTTP-only cookie. Enforce charger compatibility and reservation overlap in the backend, including the PostgreSQL overlap constraint.
- Charging quotes and reservations share `services/charging.py`. Preserve booked vehicle and tariff snapshots during profile edits and fault reassignment. Never shorten a reservation to fit a slower replacement charger. Energy quotes require confirmed vehicle input limits; a charger rating or motor output is not a vehicle input limit.
- A completed transaction does not free its physical bay. Preserve occupancy until OCPP Available or an operator confirms it is clear. Keep preparation/occupancy, charging completion, reserved departure and overstay distinct. Driver reminders are currently in-app while the portal is open.
- Maintain manufacturer specifications in `backend/app/data/vehicle_catalogue.json` with source URLs, edition notes and a check date. Keep published range separate from current driving range and installed capacity separate from measured battery health. Unknown specs stay null.
- Use `backend/app/core/clock.py` for business time. Use timezone-aware timestamps and render local booking times in IST. Publish live events after the database transaction commits.
- Run one backend process for the pilot because the scheduler and OCPP connections use in-process state. Keep `/ocpp` on the private network and protect the browser-facing `/ws/live` endpoint for hosted deployments.
- The pilot uses simulated hardware and mock or test-mode payments. Label synthetic registrations, charger data, and backtest results clearly. VAHAN intake is scoped to MH12 and MH14. Keep the importer’s coverage checks in place when replacing a synthetic series.
- The real VAHAN import covers electric motor-car registrations combined across MH12 and MH14. Treat this as a Pune-wide pilot series within those two RTOs. Map layers must distinguish observed charging activity, forecast growth, and composite site scores. Display unavailable metrics explicitly and keep individual driver information out of map data.

## Checks before handoff

- Run `.\scripts\test.ps1` from the root for the backend and frontend checks. Backend tests require PostGIS and Redis. Set `TEST_DATABASE_URL` to a disposable local database ending in `_test` because pytest rebuilds its schema. The fixed-time rehearsal uses a separate disposable `_demo` database.
- After a model change, add an Alembic revision, apply it locally, and run `alembic check` against the upgraded database. Verify seed changes can run repeatedly.
- After changing API routes or schemas, run `.\.venv\Scripts\python -m app.export_openapi` from `backend/`, then `npm run api:types` from `frontend/`. Include both generated files.
- From `frontend/`, run `npm run lint`, `npm run format:check`, `npm run typecheck`, and `npm run build` for frontend changes. For booking, simulator, operator, or planner workflow changes, run `npm run e2e` against a freshly seeded disposable local stack with the simulator connected. Set `PW_CHANNEL` to `chrome` or `msedge` to use an installed browser.
