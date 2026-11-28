# Start Mokuroku for phone use on the same Wi-Fi / hotspot.
# Binds 0.0.0.0:3000, opens firewall, prints LAN URL.
# Pass -AuthUrl http://127.0.0.1:3000 to keep Auth.js callbacks on localhost (e.g. in-Cursor browser).
param([string]$AuthUrl = "")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

$wifi = Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object {
    $_.IPAddress -notlike "127.*" -and
    $_.IPAddress -notlike "169.254.*" -and
    $_.InterfaceAlias -match "Wi-?Fi|WLAN|Wireless|Hotspot|Local Area Connection\*"
  } |
  Sort-Object -Property InterfaceMetric |
  Select-Object -First 1

if (-not $wifi) {
  $wifi = Get-NetIPAddress -AddressFamily IPv4 |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.IPAddress -notlike "192.168.56.*" } |
    Select-Object -First 1
}

$ip = if ($wifi) { $wifi.IPAddress } else { "127.0.0.1" }
$port = 3000
$url = "http://${ip}:${port}"

Write-Host "Ensuring mobile demo login..."
pnpm exec tsx scripts/ensure-mobile-login.ts

$ruleName = "Mokuroku Mobile 3000"
$existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
if (-not $existing) {
  try {
    New-NetFirewallRule -DisplayName $ruleName -Direction Inbound -Action Allow -Protocol TCP -LocalPort $port -Profile Any | Out-Null
    Write-Host "Firewall rule added: $ruleName"
  } catch {
    Write-Host "Could not add firewall rule (need Admin). Continue anyway."
  }
} else {
  Enable-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue | Out-Null
}

$env:AUTH_TRUST_HOST = "true"
$env:AUTH_URL = if ($AuthUrl) { $AuthUrl } else { $url }
$env:AUTH_DEV_REVEAL_TEMP = "false"
$env:NODE_ENV = "production"

Write-Host ""
Write-Host "========================================"
Write-Host " Mokuroku mobile"
Write-Host " Open on phone (same Wi-Fi/hotspot):"
Write-Host "   $url"
Write-Host " AUTH_URL: $($env:AUTH_URL)"
Write-Host " Login: demo@mokuroku.local (password unchanged)"
Write-Host "========================================"
Write-Host ""

# Free the port if a previous instance holds it
$owners = @(Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
  Select-Object -ExpandProperty OwningProcess -Unique)
foreach ($procId in $owners) {
  if ($procId -and $procId -ne 0) {
    Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
  }
}
Start-Sleep -Seconds 1

pnpm exec next start -H 0.0.0.0 -p $port
