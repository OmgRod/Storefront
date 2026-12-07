import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { EnvConfig, StoreConfig } from './types.js';

function normalizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, '');
}

export const env: EnvConfig = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  publicBaseUrl: normalizeBaseUrl(process.env.PUBLIC_BASE_URL ?? 'https://apps.omgrod.me'),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://storefront:storefront@localhost:5432/storefront',
  adminUsername: process.env.ADMIN_USERNAME ?? 'admin',
  adminPassword: process.env.ADMIN_PASSWORD ?? 'admin',
  cookieSecret: process.env.COOKIE_SECRET ?? 'dev-insecure-cookie-secret-change-me',
  cookieSecure: (process.env.COOKIE_SECURE ?? 'true').toLowerCase() === 'true',
  dataDir: process.env.DATA_DIR ?? path.resolve(process.cwd(), 'data'),
  configPath: process.env.CONFIG_PATH ?? path.resolve(process.cwd(), 'data/config/apps.config.yaml'),
  altstoreDir: process.env.ALTSTORE_DIR ?? path.resolve(process.cwd(), 'data/public/altstore'),
  fdroidDir: process.env.FDROID_DIR ?? path.resolve(process.cwd(), 'data/fdroid'),
  linuxDir: process.env.LINUX_DIR ?? path.resolve(process.cwd(), 'data/linux'),
  flatpakDir: process.env.FLATPAK_DIR ?? path.resolve(process.cwd(), 'data/public/flatpak'),
};

let currentConfig: StoreConfig | null = null;
let lastLoadedAt: Date | null = null;
let lastError: string | null = null;

function ensureConfigFileExists(): void {
  const dir = path.dirname(env.configPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(env.configPath)) {
    const examplePath = path.resolve(process.cwd(), 'config/apps.config.example.yaml');
    if (fs.existsSync(examplePath)) {
      fs.copyFileSync(examplePath, env.configPath);
    } else {
      throw new Error(`Config file not found at ${env.configPath} and no example config available.`);
    }
  }
}

export function loadStoreConfig(): StoreConfig {
  ensureConfigFileExists();
  const raw = fs.readFileSync(env.configPath, 'utf8');
  const parsed = yaml.load(raw) as StoreConfig;

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid apps.config.yaml: missing top-level object');
  }

  // PUBLIC_BASE_URL env var takes precedence if explicitly set
  const baseUrl = process.env.PUBLIC_BASE_URL
    ? normalizeBaseUrl(process.env.PUBLIC_BASE_URL)
    : normalizeBaseUrl(parsed.baseUrl || env.publicBaseUrl);

  const config: StoreConfig = {
    ...parsed,
    baseUrl,
    apps: parsed.apps ?? [],
  };

  currentConfig = config;
  lastLoadedAt = new Date();
  lastError = null;
  return config;
}

export function getStoreConfig(): StoreConfig {
  if (!currentConfig) {
    return loadStoreConfig();
  }
  return currentConfig;
}

export function getConfigStatus() {
  return {
    configPath: env.configPath,
    lastLoadedAt: lastLoadedAt ? lastLoadedAt.toISOString() : null,
    lastError,
    appCount: currentConfig?.apps.length ?? 0,
  };
}

export function watchStoreConfig(onReload: (cfg: StoreConfig) => Promise<void> | void): fs.FSWatcher {
  ensureConfigFileExists();
  let debounceTimer: NodeJS.Timeout | null = null;

  return fs.watch(env.configPath, { persistent: false }, () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      try {
        const updated = loadStoreConfig();
        await onReload(updated);
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
        console.error('[config] Failed to reload config:', lastError);
      }
    }, 300);
  });
}
