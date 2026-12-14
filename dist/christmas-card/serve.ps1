param(
  [string]$Open = "index.html",
  [int]$Port = 8766,
  [switch]$NoBrowser
)

# Local static server for the offline Christmas card package.
# Uses a raw TCP listener so no administrator rights or URL ACL are required.
# Keep this file pure ASCII: Windows PowerShell 5.1 reads .ps1 as ANSI when
# there is no BOM, so non-ASCII text could be mis-parsed.

$ErrorActionPreference = "Stop"
$script:Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$script:Base = "http://127.0.0.1:$Port/"

$script:Mime = @{
  ".html" = "text/html; charset=utf-8"
  ".htm"  = "text/html; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".jpg"  = "image/jpeg"
  ".jpeg" = "image/jpeg"
  ".png"  = "image/png"
  ".webp" = "image/webp"
  ".gif"  = "image/gif"
  ".svg"  = "image/svg+xml"
  ".ico"  = "image/x-icon"
  ".mp3"  = "audio/mpeg"
  ".m4a"  = "audio/mp4"
  ".wav"  = "audio/wav"
  ".ogg"  = "audio/ogg"
  ".flac" = "audio/flac"
  ".aac"  = "audio/aac"
  ".txt"  = "text/plain; charset=utf-8"
}

function Get-MimeType([string]$path) {
  $ext = [System.IO.Path]::GetExtension($path).ToLowerInvariant()
  if ($script:Mime.ContainsKey($ext)) { return $script:Mime[$ext] }
  return "application/octet-stream"
}

function Read-Exactly($stream, [byte[]]$buffer, [int]$count) {
  $offset = 0
  while ($offset -lt $count) {
    $n = $stream.Read($buffer, $offset, $count - $offset)
    if ($n -le 0) { throw "Connection closed" }
    $offset += $n
  }
}

function Write-Headers($stream, [string]$text) {
  $bytes = [System.Text.Encoding]::ASCII.GetBytes($text)
  $stream.Write($bytes, 0, $bytes.Length)
}

function Send-Simple($stream, [int]$code, [string]$reason, [string]$bodyText, [string]$type) {
  $body = [System.Text.Encoding]::UTF8.GetBytes($bodyText)
  $head = "HTTP/1.1 $code $reason`r`n"
  $head += "Content-Type: $type`r`n"
  $head += "Content-Length: $($body.Length)`r`n"
  $head += "Cache-Control: no-store, no-cache, must-revalidate, max-age=0`r`n"
  $head += "Connection: close`r`n`r`n"
  Write-Headers $stream $head
  if ($body.Length -gt 0) { $stream.Write($body, 0, $body.Length) }
}

try {
  $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
  $listener.Start()
} catch {
  Write-Host "Port $Port is already serving the card. Opening the browser only."
  if (-not $NoBrowser) { Start-Process ($script:Base + $Open) }
  exit 0
}

Write-Host "Christmas card server running at $($script:Base)"
Write-Host "Close this window to stop the server."
if (-not $NoBrowser) { Start-Process ($script:Base + $Open) }

$pattern = @(13, 10, 13, 10)
$oneByte = New-Object byte[] 1

while ($true) {
  $client = $null
  try {
    $client = $listener.AcceptTcpClient()
    $client.NoDelay = $true
    $stream = $client.GetStream()
    $stream.ReadTimeout = 15000

    $headerBytes = New-Object System.Collections.Generic.List[byte]
    $matched = 0
    while ($true) {
      $n = $stream.Read($oneByte, 0, 1)
      if ($n -le 0) { throw "Empty request" }
      $headerBytes.Add($oneByte[0])
      if ($oneByte[0] -eq $pattern[$matched]) {
        $matched++
      } else {
        $matched = 0
        if ($oneByte[0] -eq 13) { $matched = 1 }
      }
      if ($matched -eq 4) { break }
    }

    $headerText = [System.Text.Encoding]::ASCII.GetString($headerBytes.ToArray())
    $parts = $headerText -split "`r`n"
    $requestLine = ($parts[0] -split ' ')
    if ($requestLine.Length -lt 2) { throw "Bad request line" }
    $method = $requestLine[0].ToUpperInvariant()
    $rawPath = $requestLine[1]

    $headers = @{}
    for ($i = 1; $i -lt $parts.Length; $i++) {
      if (-not $parts[$i]) { continue }
      $idx = $parts[$i].IndexOf(':')
      if ($idx -gt 0) {
        $key = $parts[$i].Substring(0, $idx).Trim().ToLowerInvariant()
        $headers[$key] = $parts[$i].Substring($idx + 1).Trim()
      }
    }

    $contentLength = 0
    if ($headers.ContainsKey("content-length")) {
      $parsed = 0
      if ([int]::TryParse($headers["content-length"], [ref]$parsed)) { $contentLength = $parsed }
    }

    $urlPath = ($rawPath -split '\?', 2)[0]
    $urlPath = [System.Uri]::UnescapeDataString($urlPath)
    if ($urlPath -eq "/") { $urlPath = "/" + $Open }

    if ($urlPath -eq "/__lan.json") {
      Send-Simple $stream 200 "OK" ('{"port":' + $Port + ',"ips":[]}') "application/json; charset=utf-8"
      $stream.Flush()
      $client.Close()
      continue
    }

    if ($method -eq "POST") {
      $match = [regex]::Match($urlPath, '^/__photo/([a-f0-9]{32})/([0-3])$')
      if (-not $match.Success -or $contentLength -le 0 -or $contentLength -gt 1500000) {
        Send-Simple $stream 400 "Bad Request" "bad photo request" "text/plain; charset=utf-8"
        $stream.Flush()
        $client.Close()
        continue
      }
      $body = New-Object byte[] $contentLength
      Read-Exactly $stream $body $contentLength
      if ($body.Length -lt 3 -or $body[0] -ne 255 -or $body[1] -ne 216 -or $body[2] -ne 255) {
        Send-Simple $stream 415 "Unsupported Media Type" "jpeg required" "text/plain; charset=utf-8"
        $stream.Flush()
        $client.Close()
        continue
      }
      $cardId = $match.Groups[1].Value
      $index = $match.Groups[2].Value
      $photoDir = Join-Path $script:Root ("photos\" + $cardId)
      [System.IO.Directory]::CreateDirectory($photoDir) | Out-Null
      $target = Join-Path $photoDir ($index + ".jpg")
      [System.IO.File]::WriteAllBytes($target, $body)
      $payload = '{"path":"photos/' + $cardId + '/' + $index + '.jpg"}'
      Send-Simple $stream 200 "OK" $payload "application/json; charset=utf-8"
      $stream.Flush()
      $client.Close()
      continue
    }

    if ($method -ne "GET" -and $method -ne "HEAD") {
      Send-Simple $stream 405 "Method Not Allowed" "method not allowed" "text/plain; charset=utf-8"
      $stream.Flush()
      $client.Close()
      continue
    }

    $relative = $urlPath.TrimStart('/') -replace '/', '\'
    $full = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($script:Root, $relative))
    # Require a separator boundary: StartsWith(Root) alone also accepts sibling
    # folders whose names merely begin with Root (e.g. "<Root>-BACKUP").
    $sep = [System.IO.Path]::DirectorySeparatorChar
    $rootPrefix = $script:Root.TrimEnd($sep) + $sep
    if (-not ($full.Equals($script:Root, [System.StringComparison]::OrdinalIgnoreCase) -or
              $full.StartsWith($rootPrefix, [System.StringComparison]::OrdinalIgnoreCase))) {
      Send-Simple $stream 400 "Bad Request" "invalid path" "text/plain; charset=utf-8"
      $stream.Flush()
      $client.Close()
      continue
    }
    if (-not [System.IO.File]::Exists($full)) {
      Send-Simple $stream 404 "Not Found" "not found" "text/plain; charset=utf-8"
      $stream.Flush()
      $client.Close()
      continue
    }

    $bytes = [System.IO.File]::ReadAllBytes($full)
    $status = 200
    $reason = "OK"
    $start = [int64]0
    $end = [int64]($bytes.Length - 1)
    $contentRange = ""
    if ($headers.ContainsKey("range") -and $headers["range"] -match '^bytes=(\d+)-(\d*)$') {
      $start = [int64]$matches[1]
      if ($matches[2]) { $end = [int64]$matches[2] }
      if ($start -lt $bytes.Length -and $end -ge $bytes.Length) { $end = $bytes.Length - 1 }
      if ($start -ge $bytes.Length -or $end -lt $start) {
        Send-Simple $stream 416 "Range Not Satisfiable" "bad range" "text/plain; charset=utf-8"
        $stream.Flush()
        $client.Close()
        continue
      }
      $status = 206
      $reason = "Partial Content"
      $contentRange = "Content-Range: bytes $start-$end/$($bytes.Length)`r`n"
    }

    $length = [int]($end - $start + 1)
    $head = "HTTP/1.1 $status $reason`r`n"
    $head += "Content-Type: $(Get-MimeType $full)`r`n"
    $head += "Content-Length: $length`r`n"
    $head += "Accept-Ranges: bytes`r`n"
    $head += $contentRange
    $head += "Cache-Control: no-store, no-cache, must-revalidate, max-age=0`r`n"
    $head += "Connection: close`r`n`r`n"
    Write-Headers $stream $head
    if ($method -ne "HEAD" -and $length -gt 0) {
      $stream.Write($bytes, [int]$start, $length)
    }
    $stream.Flush()
    $client.Close()
  } catch {
    if ($client) { try { $client.Close() } catch { } }
  }
}
