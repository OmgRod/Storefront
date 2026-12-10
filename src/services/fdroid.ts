import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import yaml from 'js-yaml';
import { env, getStoreConfig } from '../config.js';
import { listAppsFromDb } from '../db/apps.js';
import { stripMarkdown } from '../utils/markdown.js';
import { StoreConfig } from '../types.js';

const execFileAsync = promisify(execFile);

let isRunning = false;
let pendingRun = false;
let lastUpdatedAt: Date | null = null;
let lastError: string | null = null;
let pendingResolvers: Array<{ resolve: () => void; reject: (err: Error) => void }> = [];

export async function ensureFdroidDirs(): Promise<void> {
  await fs.mkdir(path.join(env.fdroidDir, 'repo'), { recursive: true });
  await fs.mkdir(path.join(env.fdroidDir, 'metadata'), { recursive: true });
}

export async function syncFdroidMetadata(_config: StoreConfig = getStoreConfig()): Promise<void> {
  await ensureFdroidDirs();
  const metadataDir = path.join(env.fdroidDir, 'metadata');
  const dbApps = await listAppsFromDb();

  for (const app of dbApps) {
    if (!app.android?.enabled || !app.android.packageName) continue;

    const metadata = {
      Categories: app.android.categories ?? ['System'],
      License: app.android.license ?? 'Unknown',
      ...(app.android.sourceCodeUrl ? { SourceCode: app.android.sourceCodeUrl } : {}),
      Name: app.name,
      AutoName: app.name,
      Summary: stripMarkdown(app.subtitle || app.name),
      Description: stripMarkdown(app.description || app.subtitle || app.name),
    };

    const ymlPath = path.join(metadataDir, `${app.android.packageName}.yml`);
    const tmpPath = `${ymlPath}.tmp`;
    await fs.writeFile(tmpPath, yaml.dump(metadata, { lineWidth: 120 }), 'utf8');
    await fs.rename(tmpPath, ymlPath);
  }
}

export async function syncFdroidConfig(config: StoreConfig = getStoreConfig()): Promise<void> {
  const configYmlPath = path.join(env.fdroidDir, 'config.yml');
  const exists = await fs.access(configYmlPath).then(() => true).catch(() => false);
  if (!exists) return;

  const raw = await fs.readFile(configYmlPath, 'utf8');
  const parsed = (yaml.load(raw) as Record<string, unknown>) ?? {};
  parsed.repo_url = `${config.baseUrl}/fdroid/repo`;
  parsed.repo_name = config.storeName;
  parsed.repo_description = config.storeDescription;

  const tmpPath = `${configYmlPath}.tmp`;
  await fs.writeFile(tmpPath, yaml.dump(parsed, { lineWidth: 120 }), 'utf8');
  await fs.rename(tmpPath, configYmlPath);
}

async function runFdroidUpdateOnce(): Promise<void> {
  await ensureFdroidDirs();
  const config = getStoreConfig();
  await syncFdroidMetadata(config);

  const configYmlPath = path.join(env.fdroidDir, 'config.yml');
  const keystorePath = path.join(env.fdroidDir, 'keystore.p12');

  const hasConfig = await fs.access(configYmlPath).then(() => true).catch(() => false);
  if (!hasConfig) {
    console.log('[fdroid] Initializing F-Droid workspace with fdroid init...');
    await execFileAsync('fdroid', ['init'], {
      cwd: env.fdroidDir,
      timeout: 2 * 60 * 1000,
    });
  }

  await syncFdroidConfig(config);

  const hasKeystore = await fs.access(keystorePath).then(() => true).catch(() => false);
  const args = hasKeystore ? ['update'] : ['update', '--create-key'];
  if (!hasKeystore) {
    console.log('[fdroid] No keystore.p12 found, running fdroid update --create-key...');
  }

  const { stdout, stderr } = await execFileAsync('fdroid', args, {
    cwd: env.fdroidDir,
    timeout: 5 * 60 * 1000,
    maxBuffer: 10 * 1024 * 1024,
  });

  if (stdout) console.log('[fdroid]', stdout.trim());
  if (stderr) console.warn('[fdroid]', stderr.trim());
}

export function enqueueFdroidUpdate(): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    pendingResolvers.push({ resolve, reject });
    if (isRunning) {
      pendingRun = true;
      return;
    }
    void processQueue();
  });
}

async function processQueue(): Promise<void> {
  isRunning = true;
  do {
    pendingRun = false;
    const currentBatch = pendingResolvers;
    pendingResolvers = [];
    try {
      await runFdroidUpdateOnce();
      lastUpdatedAt = new Date();
      lastError = null;
      for (const p of currentBatch) p.resolve();
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      lastError = error.message;
      console.error('[fdroid] fdroid update failed:', error.message);
      for (const p of currentBatch) p.reject(error);
    }
  } while (pendingRun || pendingResolvers.length > 0);
  isRunning = false;
}

export function getFdroidStatus() {
  return {
    running: isRunning,
    lastUpdatedAt: lastUpdatedAt ? lastUpdatedAt.toISOString() : null,
    lastError,
  };
}
