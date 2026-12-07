import fs from 'node:fs/promises';
import path from 'node:path';
import { env, getStoreConfig } from '../config.js';
import { listAppsFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { ReleaseRecord } from '../types.js';
import { stripMarkdown } from '../utils/markdown.js';

export async function ensureAltstoreDirs(): Promise<void> {
  await fs.mkdir(path.join(env.altstoreDir, 'ipa'), { recursive: true });
}

export async function rebuildAltstoreIndex(): Promise<{ appCount: number; versionCount: number }> {
  await ensureAltstoreDirs();
  const config = getStoreConfig();

  const { rows: releases } = await pool.query<ReleaseRecord>(
    `SELECT id, app_slug, platform, version, version_code, title, description,
            min_os_version, file_name, file_size, sha256, external_url, created_at
     FROM releases
     WHERE platform = 'ios'
     ORDER BY created_at DESC`
  );

  const releasesBySlug = new Map<string, ReleaseRecord[]>();
  for (const rel of releases) {
    const list = releasesBySlug.get(rel.app_slug) ?? [];
    list.push(rel);
    releasesBySlug.set(rel.app_slug, list);
  }

  let totalVersions = 0;
  const dbApps = await listAppsFromDb();
  const apps = dbApps
    .filter((app) => app.ios?.enabled)
    .map((app) => {
      const appReleases = releasesBySlug.get(app.slug) ?? [];
      totalVersions += appReleases.length;

      const versions = appReleases.map((rel) => ({
        version: rel.version,
        date: rel.created_at.toISOString(),
        localizedDescription: stripMarkdown(rel.description?.trim() ? rel.description : rel.title),
        downloadURL: rel.external_url
          ? rel.external_url
          : `${config.baseUrl}/altstore/ipa/${encodeURIComponent(app.slug)}/${encodeURIComponent(rel.file_name)}`,
        size: Number(rel.file_size),
        sha256: rel.sha256,
        ...(rel.min_os_version ? { minOSVersion: rel.min_os_version } : {}),
      }));

      const permissions =
        app.ios?.permissions && app.ios.permissions.length > 0
          ? {
              entitlements: [],
              privacy: Object.fromEntries(
                app.ios.permissions.map((p) => [p.type, p.usageDescription])
              ),
            }
          : undefined;

      return {
        name: app.name,
        bundleIdentifier: app.ios!.bundleIdentifier,
        developerName: app.developerName,
        subtitle: app.subtitle,
        localizedDescription: app.description,
        iconURL: app.iconUrl,
        tintColor: app.tintColor ?? config.tintColor ?? '#4F46E5',
        category: 'utilities',
        screenshots: app.screenshotUrls ?? [],
        ...(permissions ? { appPermissions: permissions } : {}),
        versions,
      };
    })
    .filter((app) => app.versions.length > 0);

  await pool.query(
    `UPDATE news SET url = $1 || '/news/' || identifier WHERE url IS NULL OR url = ''`,
    [config.baseUrl]
  );

  const { rows: newsRows } = await pool.query<{
    identifier: string;
    title: string;
    caption: string;
    date: string;
    tint_color: string | null;
    image_url: string | null;
    url: string | null;
    ios_bundle_id: string | null;
    notify: boolean;
  }>(
    `SELECT n.identifier, n.title, n.caption, n.date, n.tint_color, n.image_url, n.url,
            a.ios_bundle_id, n.notify
     FROM news n
     LEFT JOIN apps a ON a.slug = n.app_slug
     ORDER BY n.date DESC, n.created_at DESC`
  );

  const news = newsRows.map((n) => ({
    title: n.title,
    identifier: n.identifier,
    caption: n.caption,
    date: n.date,
    ...(n.tint_color ? { tintColor: n.tint_color } : {}),
    ...(n.image_url ? { imageURL: n.image_url } : {}),
    url: n.url || `${config.baseUrl}/news/${n.identifier}`,
    ...(n.ios_bundle_id ? { appID: n.ios_bundle_id } : {}),
    notify: Boolean(n.notify),
  }));

  const sourceJson = {
    name: config.storeName,
    subtitle: config.storeSubtitle,
    description: config.storeDescription,
    identifier: config.altstoreIdentifier,
    apiVersion: 'v2',
    sourceURL: `${config.baseUrl}/altstore/index.json`,
    iconURL: config.storeIconUrl,
    ...(config.storeHeaderUrl ? { headerURL: config.storeHeaderUrl } : {}),
    website: config.baseUrl,
    tintColor: config.tintColor ?? '#4F46E5',
    apps,
    news,
  };

  const targetPath = path.join(env.altstoreDir, 'index.json');
  const tmpPath = `${targetPath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(sourceJson, null, 2), 'utf8');
  await fs.rename(tmpPath, targetPath);

  return { appCount: apps.length, versionCount: totalVersions };
}
