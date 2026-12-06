#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

read -rp "Public Base URL [https://apps.omgrod.me]: " PUBLIC_BASE_URL
PUBLIC_BASE_URL="${PUBLIC_BASE_URL:-https://apps.omgrod.me}"
PUBLIC_BASE_URL="${PUBLIC_BASE_URL%/}"

read -rp "Admin Username [admin]: " ADMIN_USERNAME
ADMIN_USERNAME="${ADMIN_USERNAME:-admin}"

read -rp "Use Secure Cookies (true for HTTPS, false for local HTTP) [true]: " COOKIE_SECURE
COOKIE_SECURE="${COOKIE_SECURE:-true}"

gen_hex() {
  local bytes="$1"
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex "$bytes"
  else
    head -c "$bytes" /dev/urandom | od -An -tx1 | tr -d ' \n'
  fi
}

POSTGRES_PASSWORD="$(gen_hex 20)"
ADMIN_PASSWORD="$(gen_hex 16)"
COOKIE_SECRET="$(gen_hex 32)"

cat > .env <<EOF
PUBLIC_BASE_URL=${PUBLIC_BASE_URL}
PORT=3000
HOST=0.0.0.0

DATABASE_URL=postgres://storefront:${POSTGRES_PASSWORD}@db:5432/storefront
POSTGRES_USER=storefront
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
POSTGRES_DB=storefront

ADMIN_USERNAME=${ADMIN_USERNAME}
ADMIN_PASSWORD=${ADMIN_PASSWORD}

COOKIE_SECRET=${COOKIE_SECRET}
COOKIE_SECURE=${COOKIE_SECURE}

DATA_DIR=/data
CONFIG_PATH=/data/config/apps.config.yaml
ALTSTORE_DIR=/data/public/altstore
FDROID_DIR=/data/fdroid
EOF

mkdir -p data/config data/fdroid/repo data/fdroid/metadata data/public/altstore data/public/uploads
if [ ! -f data/config/apps.config.yaml ]; then
  cp config/apps.config.example.yaml data/config/apps.config.yaml
  sed -i.bak "s|https://apps.omgrod.me|${PUBLIC_BASE_URL}|g" data/config/apps.config.yaml && rm -f data/config/apps.config.yaml.bak
fi

cat > storefront-credentials.txt <<EOF
============================================================
Storefront Setup Credentials (KEEP THIS FILE PRIVATE)
Generated: $(date -u +"%Y-%m-%dT%H:%M:%SZ")
============================================================

Public URL:       ${PUBLIC_BASE_URL}
Admin Dashboard:  ${PUBLIC_BASE_URL}/admin
AltStore Source:  ${PUBLIC_BASE_URL}/altstore/index.json
F-Droid Repo:     ${PUBLIC_BASE_URL}/fdroid/repo

Admin Username:   ${ADMIN_USERNAME}
Admin Password:   ${ADMIN_PASSWORD}

Postgres User:    storefront
Postgres Pass:    ${POSTGRES_PASSWORD}
Cookie Secret:    ${COOKIE_SECRET}

Next step:
  docker compose up -d --build
EOF
chmod 600 storefront-credentials.txt

echo ""
echo "Setup complete!"
echo "  - Wrote .env"
echo "  - Initialized data/ directories"
echo "  - Saved credentials backup to storefront-credentials.txt (gitignored)"
echo ""
echo "Run: docker compose up -d --build"
