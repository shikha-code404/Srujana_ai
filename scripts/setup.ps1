# One-time setup: Python venv + backend deps, frontend deps, .env files.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent

Push-Location "$root\backend"
if (-not (Test-Path .venv)) { python -m venv .venv }
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
$envText = [IO.File]::ReadAllText("$root\backend\.env")
if ($envText -notmatch '(?m)^JWT_SECRET=\S{32,}') {
    $bytes = New-Object byte[] 48
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    $line = "JWT_SECRET=" + [Convert]::ToBase64String($bytes)
    $envText = ($envText -replace '(?m)^JWT_SECRET=.*\r?\n?', '').TrimEnd() + "`n$line`n"
    [IO.File]::WriteAllText("$root\backend\.env", $envText)
    Write-Host "Generated JWT_SECRET in backend\.env"
}
Pop-Location

Push-Location "$root\frontend"
npm install
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
Pop-Location

Write-Host "Setup done."