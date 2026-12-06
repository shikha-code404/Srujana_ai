#!/usr/bin/env bash
# Production start for Render: apply migrations, then serve. Seeding is always manual.
set -euo pipefail
alembic upgrade head
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips="*"
