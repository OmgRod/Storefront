$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
Set-Location $RootDir

$PublicBaseUrl = Read-Host "Public Base URL [https://apps.omgrod.me]"
if ([string]::IsNullOrWhiteSpace($PublicBaseUrl)) { $PublicBaseUrl = "https://apps.omgrod.me" }
$PublicBaseUrl = $PublicBaseUrl.TrimEnd("/")

$AdminUsername = Read-Host "Admin Username [admin]"
if ([string]::IsNullOrWhiteSpace($AdminUsername)) { $AdminUsername = "admin" }

$CookieSecure = Read-Host "Use Secure Cookies (true for HTTPS, false for local HTTP) [true]"
if ([string]::IsNullOrWhiteSpace($CookieSecure)) { $CookieSecure = "true" }

function New-RandomHex([int]$Bytes) {
    $buf = New-Object byte[] $Bytes
    [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($buf)
    return ($buf | ForEach-Object { $_.ToString("x2") }) -join ""
}

$PostgresPassword = New-RandomHex 20
$AdminPassword = New-RandomHex 16
$CookieSecret = New-RandomHex 32

@"
PUBLIC_BASE_URL=$PublicBaseUrl
PORT=3000
HOST=0.0.0.0

DATABASE_URL=postgres://storefront:$PostgresPassword@db:5432/storefront
POSTGRES_USER=storefront
POSTGRES_PASSWORD=$PostgresPassword
POSTGRES_DB=storefront

ADMIN_USERNAME=$AdminUsername
ADMIN_PASSWORD=$AdminPassword

COOKIE_SECRET=$CookieSecret
COOKIE_SECURE=$CookieSecure

DATA_DIR=/data
CONFIG_PATH=/data/config/apps.config.yaml
ALTSTORE_DIR=/data/public/altstore
FDROID_DIR=/data/fdroid
"@ | Set-Content -Path ".env" -Encoding UTF8

$dirs = @(
    "data/config",
    "data/fdroid/repo",
    "data/fdroid/metadata",
    "data/public/altstore",
    "data/public/uploads"
)
foreach ($d in $dirs) {
    New-Item -ItemType Directory -Force -Path $d | Out-Null
}

if (-not (Test-Path "data/config/apps.config.yaml")) {
    $cfg = Get-Content "config/apps.config.example.yaml" -Raw
    $cfg = $cfg -replace "https://apps\.omgrod\.me", $PublicBaseUrl
    Set-Content -Path "data/config/apps.config.yaml" -Value $cfg -Encoding UTF8
}

$timestamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
@"
============================================================
Storefront Setup Credentials (KEEP THIS FILE PRIVATE)
Generated: $timestamp
============================================================

Public URL:       $PublicBaseUrl
Admin Dashboard:  $PublicBaseUrl/admin
AltStore Source:  $PublicBaseUrl/altstore/index.json
F-Droid Repo:     $PublicBaseUrl/fdroid/repo

Admin Username:   $AdminUsername
Admin Password:   $AdminPassword

Postgres User:    storefront
Postgres Pass:    $PostgresPassword
Cookie Secret:    $CookieSecret

Next step:
  docker compose up -d --build
"@ | Set-Content -Path "storefront-credentials.txt" -Encoding UTF8

Write-Host ""
Write-Host "Setup complete!" -ForegroundColor Green
Write-Host "  - Wrote .env"
Write-Host "  - Initialized data/ directories"
Write-Host "  - Saved credentials backup to storefront-credentials.txt (gitignored)"
Write-Host ""
Write-Host "Run: docker compose up -d --build"
