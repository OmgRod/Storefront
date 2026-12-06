import { getStoreConfig } from '../config.js';
import { getAppFromDb, listAppsFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { ReleaseRecord } from '../types.js';

function getDownloadUrl(baseUrl: string, rel: ReleaseRecord): string {
  if (rel.external_url) {
    return rel.external_url;
  }
  return `${baseUrl}/api/public/releases/${rel.id}/download`;
}

export async function buildScoopManifest(appSlug: string) {
  const app = await getAppFromDb(appSlug);
  if (!app || !app.windows?.enabled) {
    return null;
  }

  const { rows } = await pool.query<ReleaseRecord>(
    `SELECT id, app_slug, platform, version, version_code, title, description,
            min_os_version, file_name, file_size, sha256, external_url, created_at
     FROM releases
     WHERE app_slug = $1 AND platform = 'windows'
     ORDER BY created_at DESC
     LIMIT 1`,
    [appSlug]
  );

  const latest = rows[0];
  if (!latest) {
    return null;
  }

  const config = getStoreConfig();
  const manifest: Record<string, unknown> = {
    version: latest.version,
    description: app.subtitle || app.description || latest.description || app.name,
    homepage: config.baseUrl,
    url: getDownloadUrl(config.baseUrl, latest),
    hash: latest.sha256,
  };

  if (app.windows.bin) {
    manifest.bin = app.windows.bin;
  }

  return manifest;
}

export async function buildScoopBucketIndex() {
  const config = getStoreConfig();
  const apps = await listAppsFromDb();
  const entries: Record<string, string> = {};

  for (const app of apps) {
    if (app.windows?.enabled) {
      entries[app.slug] = `${config.baseUrl}/scoop/${encodeURIComponent(app.slug)}.json`;
    }
  }

  return {
    name: config.storeName,
    url: `${config.baseUrl}/scoop/index.json`,
    apps: entries,
  };
}
