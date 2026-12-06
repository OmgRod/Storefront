# ---- Build Stage ----
FROM node:22-bookworm AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

COPY web/package.json web/package-lock.json* ./web/
RUN npm --prefix web ci --no-audit --no-fund || npm --prefix web install --no-audit --no-fund
COPY web ./web
RUN npm --prefix web run build

# ---- Runtime Stage ----
FROM node:22-bookworm-slim AS runner
ARG TARGETARCH=amd64

ENV DEBIAN_FRONTEND=noninteractive

COPY tools/butler-linux-${TARGETARCH}.zip /tmp/butler.zip

RUN apt-get update && apt-get install -y --no-install-recommends \
    fdroidserver \
    ca-certificates \
    curl \
    git \
    && rm -rf /var/lib/apt/lists/* \
    && sed -i 's/raise ResParserError("res1 must be zero!")/pass/' /usr/lib/python3/dist-packages/androguard/core/bytecodes/axml/__init__.py \
    && python3 -c "import zipfile; zipfile.ZipFile('/tmp/butler.zip').extractall('/usr/local/bin')" \
    && chmod +x /usr/local/bin/butler \
    && rm -f /tmp/butler.zip

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --no-audit --no-fund || npm install --omit=dev --no-audit --no-fund

COPY --from=builder /app/dist ./dist
COPY src/db/migrations ./dist/db/migrations
COPY --from=builder /app/public ./public
COPY config ./config

RUN mkdir -p /data/public/altstore /data/fdroid/repo /data/fdroid/metadata /data/config

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=0.0.0.0

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://localhost:3000/health || exit 1

CMD ["node", "dist/server.js"]
