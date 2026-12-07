# Storefront

Self-hosted app distribution server for **iOS** (AltStore / SideStore / Feather / TrollApps) and **Android** (F-Droid), built with TypeScript, Fastify, React, TailwindCSS, PostgreSQL, and `fdroidserver`.

## Single-Executable All-in-One Runner

You can run Storefront as a single executable file across desktop platforms (Windows, macOS, Linux). The application packs all required services (PostgreSQL database, Node.js Fastify backend, Nginx reverse proxy, and F-Droid tools) into a **single self-contained Docker image** (`storefront-all-in-one`).

When you run the executable:
1. Automatically provisions configuration (`.env`) and secure credentials (`storefront-credentials.txt`) on first launch.
2. Initializes data directories (`data/`).
3. Automatically builds the all-in-one Docker image and runs the container with persistent volumes.

### Running from source:
```bash
npm install
npm run wrapper
```

### Automated Packaging via GitHub Actions
We've included a GitHub Actions workflow (`.github/workflows/package-executables.yml`) that automatically cross-compiles Storefront for Windows, macOS, and Linux whenever you push or trigger a workflow dispatch, saving the binaries (`storefront-win.exe`, `storefront-mac`, `storefront-linux`) as downloadable workflow artifacts.
