# Lance ou arrete le site et son serveur. Utilise par START.bat et STOP.bat.
param(
    [ValidateSet('start', 'stop')][string]$Action = 'start',
    [switch]$NoBrowser
)

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root 'backend'
$frontend = Join-Path $root 'frontend'

function Get-EnvValue([string]$Name, [string]$Default) {
    $line = Get-Content -LiteralPath (Join-Path $backend '.env') -ErrorAction SilentlyContinue |
        Where-Object { $_ -match "^\s*$Name\s*=" } | Select-Object -First 1
    if ($line) { return ($line -split '=', 2)[1].Trim().Trim('"').Trim("'") }
    return $Default
}

function Get-PortOwner([int]$Port) {
    $connection = Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue |
        Select-Object -First 1
    if (-not $connection) { return $null }
    return Get-CimInstance Win32_Process -Filter "ProcessId=$($connection.OwningProcess)"
}

function Test-Ours($Process) {
    return $Process -and "$($Process.CommandLine)".IndexOf("$root\", [StringComparison]::OrdinalIgnoreCase) -ge 0
}

function Wait-Port([int]$Port, [int]$Seconds) {
    for ($i = 0; $i -lt $Seconds; $i++) {
        if (Get-PortOwner $Port) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

$siteUrl = Get-EnvValue 'FRONTEND_URL' 'http://localhost:3000'
$services = @(
    @{ Name = 'Serveur (backend)'; Port = [int](Get-EnvValue 'PORT' '3001'); Folder = $backend; Script = 'start:dev' },
    @{ Name = 'Site (frontend)'; Port = ([Uri]$siteUrl).Port; Folder = $frontend; Script = 'dev' }
)

if ($Action -eq 'stop') {
    foreach ($service in $services) {
        $owner = Get-PortOwner $service.Port
        if (-not $owner) { Write-Host "$($service.Name) : deja arrete."; continue }
        if (-not (Test-Ours $owner)) {
            Write-Host "$($service.Name) : le port $($service.Port) est utilise par un autre programme ($($owner.Name)). Je n'y touche pas." -ForegroundColor Yellow
            continue
        }
        # Remonter jusqu'a la commande npm, sinon le serveur redemarre tout seul.
        $top = $owner
        while ($true) {
            $parent = Get-CimInstance Win32_Process -Filter "ProcessId=$($top.ParentProcessId)"
            if (-not $parent -or $parent.Name -notin 'node.exe', 'cmd.exe') { break }
            if ($parent.Name -eq 'cmd.exe' -and "$($parent.CommandLine)" -notmatch 'npm run|next |nest |dist') { break }
            $top = $parent
        }
        & taskkill.exe /PID $top.ProcessId /T /F | Out-Null
        Write-Host "$($service.Name) : arrete." -ForegroundColor Green
    }
    exit 0
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "Node.js n'est pas installe." -ForegroundColor Red
    exit 1
}
$dbPort = [int](Get-EnvValue 'DB_PORT' '5432')
if ((Get-EnvValue 'DB_HOST' 'localhost') -in 'localhost', '127.0.0.1' -and -not (Get-PortOwner $dbPort)) {
    Write-Host "La base de donnees PostgreSQL est arretee (port $dbPort). Lancez-la, puis recommencez." -ForegroundColor Red
    exit 1
}

foreach ($service in $services) {
    if (-not (Test-Path -LiteralPath (Join-Path $service.Folder 'node_modules'))) {
        Write-Host "Il manque les modules de $($service.Name). Tapez 'npm install' dans : $($service.Folder)" -ForegroundColor Red
        exit 1
    }
    $owner = Get-PortOwner $service.Port
    if (Test-Ours $owner) {
        Write-Host "$($service.Name) : deja lance (port $($service.Port))." -ForegroundColor Green
        continue
    }
    if ($owner) {
        Write-Host "$($service.Name) : le port $($service.Port) est pris par un autre programme :" -ForegroundColor Red
        Write-Host "  $($owner.Name) (numero $($owner.ProcessId)) $($owner.CommandLine)"
        Write-Host "Fermez ce programme, puis recommencez."
        exit 1
    }
    Write-Host "$($service.Name) : demarrage..."
    Start-Process -FilePath 'cmd.exe' -WorkingDirectory $service.Folder -WindowStyle Minimized `
        -ArgumentList "/k title LUXURY CARS - $($service.Name) & npm run $($service.Script)"
    if (-not (Wait-Port $service.Port 120)) {
        Write-Host "$($service.Name) n'a pas demarre. Regardez le message dans sa fenetre, en bas de l'ecran." -ForegroundColor Red
        exit 1
    }
    Write-Host "$($service.Name) : pret." -ForegroundColor Green
}

Write-Host ''
Write-Host "Le site est ouvert : $siteUrl" -ForegroundColor Green
if (-not $NoBrowser) { Start-Process $siteUrl }
exit 0
