# Start database, Redis, backend and charger simulator in Docker.
# The backend applies migrations and loads sample data as it starts.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)
foreach ($file in "backend\.env", "simulator\.env") {
    if (-not (Test-Path $file)) { throw "$file is missing. Run .\scripts\setup.ps1 first." }
}

docker compose up -d --build --wait
if ($LASTEXITCODE -ne 0) { throw "docker compose up failed. See: docker compose logs" }
Start-Sleep -Seconds 5
docker compose logs --tail 10 simulator
Invoke-RestMethod http://localhost:8000/api/v1/health | ConvertTo-Json
