param(
  [switch]$Serve,
  [switch]$SkipInstall
)
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $Root "hugo.toml"))) { $Root = Get-Location }
Set-Location $Root
$env:HUGO_CACHEDIR = Join-Path $Root ".hugo_cache"
Write-Host "Working dir: $Root"

if (-not $SkipInstall) {
  if (-not (Test-Path (Join-Path $Root "node_modules\pagefind"))) {
    Write-Host ">> npm install"
    npm install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw "npm install failed" }
  }
}

Write-Host ">> npm run build"
npm run build
if ($LASTEXITCODE -ne 0) { throw "npm run build failed" }

$pfJs = Join-Path $Root "public\pagefind\pagefind.js"
if (-not (Test-Path $pfJs)) { throw "missing $pfJs" }
$redir = Join-Path $Root "public\_redirects"
if (-not (Test-Path $redir)) { throw "missing $redir" }
Write-Host "DONE. public/ ready (pagefind + _redirects)."

if ($Serve) {
  Write-Host ">> clean-server on :1314"
  node (Join-Path $Root "scripts\clean-server.js")
}
