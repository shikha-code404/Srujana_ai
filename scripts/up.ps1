# Start Postgres + Redis + backend in Docker, then apply migrations.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)
docker compose up -d --build
docker compose exec backend alembic upgrade head
Invoke-RestMethod http://localhost:8000/api/v1/health | ConvertTo-Json