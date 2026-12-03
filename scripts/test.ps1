# Lint + test everything. Backend tests need Postgres: docker compose up -d db
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent

function Invoke-Step([scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { Pop-Location; throw "Failed: $Command" }
}

Push-Location "$root\backend"
Invoke-Step { .\.venv\Scripts\ruff check . }
Invoke-Step { .\.venv\Scripts\ruff format --check . }
Invoke-Step { .\.venv\Scripts\pytest }
Pop-Location

Push-Location "$root\frontend"
Invoke-Step { npm run lint }
Invoke-Step { npm run build }
Pop-Location
