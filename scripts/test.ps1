# Lint + test everything.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent

Push-Location "$root\backend"
.\.venv\Scripts\ruff check .
.\.venv\Scripts\ruff format --check .
.\.venv\Scripts\pytest
Pop-Location

Push-Location "$root\frontend"
npm run lint
npm run build
Pop-Location