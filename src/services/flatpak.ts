import { env, getStoreConfig } from '../config.js';
import { getAppFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { AppDefinition, LinuxBuildRecord, ReleaseRecord } from '../types.js';
import {
  deriveBuildMetadata,
  flatpakInstallScript,
  flatpakRef,
  flatpakRepoFile,
  LinuxBuildMetadata,
} from './linuxFormats.js';
import { getBuildsForApp } from './linuxBuilds.js';

export interface FlatpakPackage {
  app: AppDefinition;
  build: LinuxBuildRecord;
  meta: LinuxBuildMetadata;
}

function placeholderRelease(app: AppDefinition, build: LinuxBuildRecord): ReleaseRecord {
  return {
    id: build.release_id,
    app_slug: app.slug,
    platform: 'linux',
    version: build.version,
    version_code: null,
    title: app.name,
    description: app.description,
    min_os_version: null,
    file_name: build.file_name,
    file_size: build.file_size,
    sha256: build.sha256,
    external_url: null,
    created_at: build.created_at,
  };
}

export async function listFlatpakPackages(): Promise<FlatpakPackage[]> {
  const config = getStoreConfig();
  const result: FlatpakPackage[] = [];
  const { rows } = await pool.query<{ app_slug: string }>(
    `SELECT DISTINCT app_slug FROM linux_builds
     WHERE format = 'flatpak' AND status = 'ready'`
  );
  for (const row of rows) {
    const app = await getAppFromDb(row.app_slug);
    if (!app?.linux?.enabled) continue;
    const build = (await getBuildsForApp(app.slug)).find((b) => b.format === 'flatpak');
    if (!build) continue;
    result.push({
      app,
      build,
      meta: deriveBuildMetadata(app, placeholderRelease(app, build), config.baseUrl),
    });
  }
  return result;
}

export async function getFlatpakPackage(slug: string): Promise<FlatpakPackage | null> {
  return (await listFlatpakPackages()).find((item) => item.app.slug === slug) ?? null;
}

export function renderFlatpakRef(pkg: FlatpakPackage): string {
  const config = getStoreConfig();
  return flatpakRef(pkg.meta, config.baseUrl, config.storeName);
}

export function renderFlatpakInstallScript(pkg: FlatpakPackage): string {
  const config = getStoreConfig();
  return flatpakInstallScript(pkg.meta, config.baseUrl, config.storeName);
}

export function renderFlatpakRepoFile(): string {
  const config = getStoreConfig();
  return flatpakRepoFile(config.storeName, `${config.baseUrl}/flatpak/repo/`);
}

export function flatpakRepoUrl(): string {
  return `${getStoreConfig().baseUrl}/flatpak/repo/`;
}

export function flatpakRepoPath(): string {
  return `${env.flatpakDir}/repo`;
}
