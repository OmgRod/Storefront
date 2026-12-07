#!/usr/bin/env bash
set -e

PGDATA="/var/lib/postgresql/data"
POSTGRES_USER="${POSTGRES_USER:-storefront}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-change_this_password}"
POSTGRES_DB="${POSTGRES_DB:-storefront}"

POSTGRES_BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | head -n 1)
if [ -z "$POSTGRES_BIN" ]; then
    echo "[Entrypoint] Error: PostgreSQL bin directory not found!" >&2
    exit 1
fi

echo "[Entrypoint] Initializing PostgreSQL..."
mkdir -p "$PGDATA"
chown -R postgres:postgres /var/lib/postgresql
chmod 700 "$PGDATA"

if [ ! -s "$PGDATA/PG_VERSION" ]; then
    su -s /bin/bash postgres -c "export PATH=\"$POSTGRES_BIN:\$PATH\"; initdb -D $PGDATA"
fi

echo "[Entrypoint] Starting PostgreSQL..."
su -s /bin/bash postgres -c "export PATH=\"$POSTGRES_BIN:\$PATH\"; pg_ctl -D $PGDATA -w start"

echo "[Entrypoint] Ensuring database and user exist..."
su -s /bin/bash postgres -c "export PATH=\"$POSTGRES_BIN:\$PATH\"; psql -tc \"SELECT 1 FROM pg_roles WHERE rolname='$POSTGRES_USER'\" | grep -q 1 || psql -c \"CREATE USER $POSTGRES_USER WITH SUPERUSER PASSWORD '$POSTGRES_PASSWORD';\""
su -s /bin/bash postgres -c "export PATH=\"$POSTGRES_BIN:\$PATH\"; psql -tc \"SELECT 1 FROM pg_database WHERE datname='$POSTGRES_DB'\" | grep -q 1 || psql -c \"CREATE DATABASE $POSTGRES_DB OWNER $POSTGRES_USER;\""

echo "[Entrypoint] Configuring and starting Nginx..."
# Ensure nginx config points to app on localhost:3000
cat > /etc/nginx/conf.d/default.conf << 'EOF'
server {
    listen 80;
    server_name localhost;

    client_max_body_size 5G;

    location /fdroid/repo {
        alias /data/fdroid/repo;
        autoindex on;
        add_header Access-Control-Allow-Origin *;
    }

    location /altstore {
        alias /data/public/altstore;
        add_header Access-Control-Allow-Origin *;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF

nginx

echo "[Entrypoint] Starting Storefront Node.js application..."
cd /app
exec node dist/server.js
