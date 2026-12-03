# Run the Pune-Mumbai booking story (uses its own throwaway database).
Set-Location (Split-Path $PSScriptRoot -Parent)
docker compose exec backend python -m app.demo.scenario
exit $LASTEXITCODE
