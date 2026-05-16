# Start the full project: Docker services, backend, and frontend

$root = $PSScriptRoot

# 1. Start Docker services if not healthy
Write-Host "Checking Docker services..."
$postgres = docker ps --filter "name=social_ai_postgres" --filter "health=healthy" -q
$redis    = docker ps --filter "name=social_ai_redis"    --filter "health=healthy" -q

if (-not $postgres -or -not $redis) {
    Write-Host "Starting Docker services..."
    docker compose -f "$root\docker-compose.yml" up -d
    Write-Host "Waiting for services to become healthy..."
    $timeout = 30
    $elapsed = 0
    do {
        Start-Sleep -Seconds 2
        $elapsed += 2
        $postgres = docker ps --filter "name=social_ai_postgres" --filter "health=healthy" -q
        $redis    = docker ps --filter "name=social_ai_redis"    --filter "health=healthy" -q
    } while ((-not $postgres -or -not $redis) -and $elapsed -lt $timeout)

    if (-not $postgres -or -not $redis) {
        Write-Error "Docker services did not become healthy in time. Check 'docker compose logs'."
        exit 1
    }
}
Write-Host "Docker services are healthy."

# 2. Start backend in a new terminal window
Write-Host "Starting backend on http://localhost:3001 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; npm run start:dev"

# 3. Start frontend in a new terminal window
Write-Host "Starting frontend on http://localhost:3000 ..."
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"

Write-Host ""
Write-Host "All services started."
Write-Host "  Frontend : http://localhost:3000"
Write-Host "  Backend  : http://localhost:3001"
Write-Host "  Bull Board: http://localhost:3001/admin/queues"
