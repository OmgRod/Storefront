# ---- Build Stage ----
FROM node:22-bookworm AS builder

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

COPY web/package.json web/package-lock.json* ./web/
RUN npm --prefix web install
COPY web ./web
RUN npm --prefix web run build

# ---- Runtime Stage ----
FROM node:22-bookworm-slim AS runner

ENV DEBIAN_FRONTEND=noninteractive

RUN apt-get update && apt-get install -y --no-install-recommends \
    fdroidserver \
    openjdk-17-jdk-headless \
    apksigner \
    aapt \
    zipalign \
    ca-certificates \
    curl \
    && rm -rf /var/lib/apt/lists/* \
    && sed -i 's/raise ResParserError("res1 must be zero!")/pass/' /usr/lib/python3/dist-packages/androguard/core/bytecodes/axml/__init__.py

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev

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
