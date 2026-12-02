# One-time setup: Python venv + backend deps, frontend deps, .env files.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent

Push-Location "$root\backend"
if (-not (Test-Path .venv)) { python -m venv .venv }
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
Pop-Location

Push-Location "$root\frontend"
npm install
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
Pop-Location

Write-Host "Setup done."