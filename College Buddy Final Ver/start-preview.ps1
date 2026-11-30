# Starts a tiny local server for College Companion on port 8081, then opens it.
# The server has no dependencies beyond Windows PowerShell.
param([switch]$NoBrowser)

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$port = 8081
$url = "http://localhost:$port/"

# If the preview is already running, just open the browser and stop here.
$existing = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
if (-not $existing) {
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $port)
  try {
    $listener.Start()
  } catch {
    Write-Host "Could not start the preview: $($_.Exception.Message)" -ForegroundColor Red
    exit 1
  }
  Write-Host "College Companion is running at $url" -ForegroundColor Green
  Write-Host "Keep this window open while you use the app. Close it to stop the preview."
} else {
  Write-Host "College Companion is already running at $url" -ForegroundColor Green
}

if (-not $NoBrowser) { Start-Process $url }
if (-not $listener) { exit 0 }

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.png'  = 'image/png'
  '.ico'  = 'image/x-icon'
}

function Send($stream, $code, $type, [byte[]]$body) {
  $label = if ($code -eq 200) { 'OK' } elseif ($code -eq 404) { 'Not Found' } else { 'Forbidden' }
  $head = "HTTP/1.1 $code $label`r`nContent-Type: $type`r`nContent-Length: $($body.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n"
  $bytes = [System.Text.Encoding]::ASCII.GetBytes($head)
  $stream.Write($bytes, 0, $bytes.Length)
  if ($body.Length) { $stream.Write($body, 0, $body.Length) }
  $stream.Flush()
}

while ($true) {
  try {
    $client = $listener.AcceptTcpClient()
    $stream = $client.GetStream()
    $stream.ReadTimeout = 4000
    $reader = New-Object System.IO.StreamReader($stream, [System.Text.Encoding]::ASCII, $false, 1024, $true)
    try {
      $line = $reader.ReadLine()
      while (($h = $reader.ReadLine()) -ne $null -and $h -ne '') {}
    } catch { $client.Close(); continue }
    if (-not $line) { $client.Close(); continue }

    $parts = $line.Split(' ')
    $raw = if ($parts.Length -ge 2) { $parts[1].Split('?')[0] } else { '/' }
    $relative = [Uri]::UnescapeDataString($raw).TrimStart('/')
    if ([string]::IsNullOrWhiteSpace($relative)) { $relative = 'index.html' }

    $full = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($root, $relative))
    if (-not $full.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) {
      Send $stream 403 'text/plain' ([System.Text.Encoding]::UTF8.GetBytes('Forbidden'))
    } elseif (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
      Send $stream 404 'text/plain' ([System.Text.Encoding]::UTF8.GetBytes('Not found'))
    } else {
      $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()
      $type = if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' }
      Send $stream 200 $type ([System.IO.File]::ReadAllBytes($full))
    }
    $client.Close()
  } catch { }
}
