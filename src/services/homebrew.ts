import { getStoreConfig } from '../config.js';
import { listAppsFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { ReleaseRecord } from '../types.js';

function getDownloadUrl(baseUrl: string, rel: ReleaseRecord): string {
  if (rel.external_url) {
    return rel.external_url;
  }
  return `${baseUrl}/api/public/releases/${rel.id}/download`;
}

function escapeRubyString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export async function buildHomebrewCask(tokenOrSlug: string): Promise<string | null> {
  const apps = await listAppsFromDb();
  const app = apps.find(
    (a) => a.macos?.enabled && (a.macos.caskToken === tokenOrSlug || a.slug === tokenOrSlug)
  );

  if (!app || !app.macos?.enabled) {
    return null;
  }

  const { rows } = await pool.query<ReleaseRecord>(
    `SELECT id, app_slug, platform, version, version_code, title, description,
            min_os_version, file_name, file_size, sha256, external_url, created_at
     FROM releases
     WHERE app_slug = $1 AND platform = 'macos'
     ORDER BY created_at DESC
     LIMIT 1`,
    [app.slug]
  );

  const latest = rows[0];
  if (!latest) {
    return null;
  }

  const config = getStoreConfig();
  const token = app.macos.caskToken || app.slug;
  const appBundleName = app.macos.appName || `${app.name}.app`;
  const desc = app.subtitle || app.description || app.name;
  const downloadUrl = getDownloadUrl(config.baseUrl, latest);

  return [
    `cask "${escapeRubyString(token)}" do`,
    `  version "${escapeRubyString(latest.version)}"`,
    `  sha256 "${escapeRubyString(latest.sha256)}"`,
    '',
    `  url "${escapeRubyString(downloadUrl)}"`,
    `  name "${escapeRubyString(app.name)}"`,
    `  desc "${escapeRubyString(desc)}"`,
    `  homepage "${escapeRubyString(config.baseUrl)}"`,
    '',
    `  app "${escapeRubyString(appBundleName)}"`,
    'end',
    '',
  ].join('\n');
}
