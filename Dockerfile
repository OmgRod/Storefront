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

# ---- Runtime Stage (All-in-One: Postgres + Nginx + Node App) ----
FROM node:22-bookworm AS runner
ARG TARGETARCH=amd64

ENV DEBIAN_FRONTEND=noninteractive

COPY tools/butler-linux-${TARGETARCH}.zip /tmp/butler.zip

RUN apt-get update && apt-get install -y --no-install-recommends \
    postgresql \
    postgresql-contrib \
    nginx \
    fdroidserver \
    ca-certificates \
    curl \
    git \
    dpkg \
    flatpak \
    ostree \
    squashfs-tools \
    fakeroot \
    unzip \
    zip \
    patchelf \
    file \
    && rm -rf /var/lib/apt/lists/* \
    && sed -i 's/raise ResParserError("res1 must be zero!")/pass/' /usr/lib/python3/dist-packages/androguard/core/bytecodes/axml/__init__.py \
    && python3 -c "import zipfile; zipfile.ZipFile('/tmp/butler.zip').extractall('/usr/local/bin')" \
    && chmod +x /usr/local/bin/butler \
    && rm -f /tmp/butler.zip

# appimagetool vendor
RUN set -eux; \
    case "${TARGETARCH}" in \
      amd64) APPIMAGE_ARCH=x86_64 ;; \
      arm64) APPIMAGE_ARCH=aarch64 ;; \
      *) echo "Unsupported TARGETARCH: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    curl -fsSL "https://github.com/AppImage/appimagetool/releases/download/continuous/appimagetool-${APPIMAGE_ARCH}.AppImage" -o /tmp/appimagetool; \
    chmod +x /tmp/appimagetool; \
    mkdir -p /opt/appimagetool; \
    cd /opt/appimagetool; \
    /tmp/appimagetool --appimage-extract >/dev/null; \
    rm -f /tmp/appimagetool

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --no-audit --no-fund || npm install --omit=dev --no-audit --no-fund

COPY --from=builder /app/dist ./dist
COPY src/db/migrations ./dist/db/migrations
COPY --from=builder /app/public ./public
COPY config ./config
COPY scripts/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

RUN mkdir -p /data/public/altstore /data/public/flatpak /data/fdroid/repo /data/fdroid/metadata /data/config /data/linux /data/packages /data/releases

ENV NODE_ENV=production
ENV PORT=3000
ENV HOST=127.0.0.1
ENV DATABASE_URL=postgres://storefront:change_this_password@localhost:5432/storefront
ENV APPIMAGETOOL_PATH=/opt/appimagetool/squashfs-root/AppRun

EXPOSE 80 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://localhost/health || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
