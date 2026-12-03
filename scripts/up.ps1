# Start Postgres + Redis + backend in Docker, apply migrations and load sample data.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)
if (-not (Test-Path backend\.env)) { throw "backend\.env is missing. Run .\scripts\setup.ps1 first." }

function Invoke-Step([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "Failed: $Command" }
}

Invoke-Step { docker compose up -d --build --wait }
Invoke-Step { docker compose exec backend alembic upgrade head }
Invoke-Step { docker compose exec backend python -m app.seed }
Start-Sleep -Seconds 3
Invoke-RestMethod http://localhost:8000/api/v1/health | ConvertTo-Json
