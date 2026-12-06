# Storefront

Self-hosted app distribution server for **iOS** (AltStore / SideStore / Feather / TrollApps) and **Android** (F-Droid), built with TypeScript, Fastify, React, TailwindCSS, PostgreSQL, and `fdroidserver`.

## Quick Start

### 1. Run the setup script
- **Windows (PowerShell):**
  ```powershell
  .\scripts\setup.ps1
  ```
- **Linux / macOS:**
  ```bash
  chmod +x scripts/setup.sh
  ./scripts/setup.sh
  ```

This generates random secrets in `.env`, initializes `data/` bind-mount folders, and saves a private backup of your credentials in `storefront-credentials.txt` (gitignored).

### 2. Start with Docker Compose
```bash
docker compose up -d --build
```

### 3. Configure & Publish
- Open your `PUBLIC_BASE_URL` (e.g. `https://apps.omgrod.me`) and click **Login** in the top-right corner using the credentials from `storefront-credentials.txt`.
- In `/admin`, customize **Store Settings**, register apps in **Apps**, publish `.ipa`/`.apk` files directly, or create scoped API keys for GitHub Actions (`uses: OmgRod/Storefront@v1`).
