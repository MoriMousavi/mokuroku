# Expose the already-running (or about-to-run) local server via Cloudflare quick tunnel.
# Requires cloudflared on PATH. Prints a public https URL for the phone (any network).
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot\..

$cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue
if (-not $cloudflared) {
  Write-Host "Installing Cloudflare.cloudflared via winget..."
  winget install --id Cloudflare.cloudflared -e --accept-package-agreements --accept-source-agreements
  $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
    [System.Environment]::GetEnvironmentVariable("Path", "User")
  $cloudflared = Get-Command cloudflared -ErrorAction SilentlyContinue
}
if (-not $cloudflared) {
  throw "cloudflared not found after install. Open a new terminal and retry."
}

$port = 3000
$listening = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if (-not $listening) {
  Write-Host "Port $port is free — starting mobile server in background..."
  Start-Process -FilePath "powershell.exe" -ArgumentList @(
    "-NoProfile", "-ExecutionPolicy", "Bypass",
    "-File", (Join-Path $PSScriptRoot "start-mobile.ps1")
  ) -WindowStyle Minimized
  $deadline = (Get-Date).AddSeconds(45)
  do {
    Start-Sleep -Seconds 2
    $listening = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  } while (-not $listening -and (Get-Date) -lt $deadline)
  if (-not $listening) { throw "Server did not start on :$port" }
}

Write-Host "Starting Cloudflare quick tunnel → http://127.0.0.1:$port"
Write-Host "Keep this window open while using the phone."
Write-Host ""

# Prefer HTTP/2 when UDP/QUIC (port 7844) is blocked on the network.
& cloudflared tunnel --url "http://127.0.0.1:$port" --protocol http2 --no-autoupdate
