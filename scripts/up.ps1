# Start the app with the database configured in backend/.env.
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)
foreach ($file in "backend\.env", "simulator\.env") {
    if (-not (Test-Path $file)) { throw "$file is missing. Run .\scripts\setup.ps1 first." }
}

$database = Get-Content -LiteralPath "backend\.env" | Where-Object { $_ -match '^DATABASE_URL=' }
if ($database -match '@[\w.-]+\.(supabase\.co|pooler\.supabase\.com)[:/]') {
    $backend = (Resolve-Path backend).Path
    $simulator = (Resolve-Path simulator).Path
    $python = Join-Path $backend ".venv\Scripts\python.exe"
    $logs = Join-Path ([IO.Path]::GetTempPath()) "evconnect-pune-runtime"
    New-Item -ItemType Directory -Path $logs -Force | Out-Null

    $listener = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
    if (-not $listener) {
        Start-Process -FilePath $python -WorkingDirectory $backend -WindowStyle Hidden `
            -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
            -RedirectStandardOutput (Join-Path $logs "supabase-start.log") `
            -RedirectStandardError (Join-Path $logs "supabase-start.err.log")
    }

    $health = $null
    for ($attempt = 0; $attempt -lt 10 -and $health.status -ne "ok"; $attempt++) {
        try {
            $health = Invoke-RestMethod http://127.0.0.1:8000/api/v1/health -TimeoutSec 3
        } catch {
            Start-Sleep -Seconds 1
        }
    }
    if ($health.status -ne "ok") { throw "EVConnect API is unhealthy. See $logs." }

    $simPath = Join-Path $simulator "charger_sim.py"
    $simStarted = Get-CimInstance Win32_Process -Filter "Name = 'python.exe'" |
        Where-Object { $_.CommandLine -like "*$simPath*" }
    $simConnected = Get-NetTCPConnection -RemotePort 8000 -State Established -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique |
        ForEach-Object { Get-CimInstance Win32_Process -Filter "ProcessId = $_" } |
        Where-Object { $_.CommandLine -match 'charger_sim\.py' }
    if (-not ($simStarted -or $simConnected)) {
        Start-Process -FilePath $python -WorkingDirectory $simulator -WindowStyle Hidden `
            -ArgumentList "-m", "dotenv", "-f", ".env", "run", "--", ('"{0}"' -f $python), ('"{0}"' -f $simPath) `
            -RedirectStandardOutput (Join-Path $logs "supabase-simulator.log") `
            -RedirectStandardError (Join-Path $logs "supabase-simulator.err.log")
    }
    $health | ConvertTo-Json
    return
}

# The local Docker stack applies migrations and loads sample data on startup.
docker compose up -d --build --wait
if ($LASTEXITCODE -ne 0) { throw "docker compose up failed. See: docker compose logs" }
Start-Sleep -Seconds 5
docker compose logs --tail 10 simulator
Invoke-RestMethod http://localhost:8000/api/v1/health | ConvertTo-Json
