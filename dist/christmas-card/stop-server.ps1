# Independent stopper for the Christmas card server.
# Stops only the process listening on port 8766; idempotent when nothing runs.
# Keep this file pure ASCII (Windows PowerShell 5.1 reads .ps1 as ANSI without BOM).

$port = 8766
$conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if (-not $conns) {
    Write-Host "No card server listening on port $port. Nothing to stop."
    exit 0
}
foreach ($c in $conns) {
    $proc = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
    if (-not $proc) { continue }
    if ($proc.ProcessName -match '^(powershell|pwsh|python|pythonw)$') {
        Stop-Process -Id $proc.Id -Force
        Write-Host "Stopped PID $($proc.Id) ($($proc.ProcessName)) on port $port."
    } else {
        Write-Host "Skipped PID $($proc.Id) ($($proc.ProcessName)) - not a card server."
    }
}
