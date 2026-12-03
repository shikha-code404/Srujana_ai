# Setup: Python venv + backend deps, frontend deps, .env files and local secrets.
$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent

function New-Secret {
    $bytes = New-Object byte[] 48
    [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
    [Convert]::ToBase64String($bytes)
}

# Sets NAME=value in an .env file unless it already has a value of 32+ characters.
function Set-EnvSecret([string]$Path, [string]$Name, [string]$Value) {
    $text = [IO.File]::ReadAllText($Path)
    if ($text -match "(?m)^$Name=\S{32,}") { return }
    $text = ($text -replace "(?m)^$Name=.*\r?\n?", "").TrimEnd() + "`n$Name=$Value`n"
    [IO.File]::WriteAllText($Path, $text)
    Write-Host "Set $Name in $Path"
}

foreach ($dir in "backend", "simulator") {
    if (-not (Test-Path "$root\$dir\.env")) { Copy-Item "$root\$dir\.env.example" "$root\$dir\.env" }
}
Set-EnvSecret "$root\backend\.env" "JWT_SECRET" (New-Secret)
Set-EnvSecret "$root\backend\.env" "SIM_TOKEN" (New-Secret)
$token = [regex]::Match([IO.File]::ReadAllText("$root\backend\.env"), "(?m)^SIM_TOKEN=(\S+)").Groups[1].Value
Set-EnvSecret "$root\simulator\.env" "SIM_TOKEN" $token

Push-Location "$root\backend"
if (-not (Test-Path .venv)) { python -m venv .venv }
.\.venv\Scripts\python -m pip install -r requirements-dev.txt
Pop-Location

Push-Location "$root\frontend"
npm install
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
Pop-Location

Write-Host "Setup done."
