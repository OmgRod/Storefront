import { pool } from './index.js';
import { AppDefinition } from '../types.js';

interface DbAppRow {
  slug: string;
  name: string;
  developer_name: string;
  subtitle: string;
  description: string;
  icon_url: string;
  tint_color: string | null;
  screenshot_urls: string[];
  ios_enabled: boolean;
  ios_bundle_id: string | null;
  android_enabled: boolean;
  android_package_name: string | null;
  android_categories: string[];
  android_license: string | null;
  android_source_code_url: string | null;
}

function mapRow(row: DbAppRow): AppDefinition {
  return {
    slug: row.slug,
    name: row.name,
    developerName: row.developer_name,
    subtitle: row.subtitle,
    description: row.description,
    iconUrl: row.icon_url,
    tintColor: row.tint_color ?? undefined,
    screenshotUrls: row.screenshot_urls ?? [],
    ios: row.ios_enabled && row.ios_bundle_id
      ? { enabled: true, bundleIdentifier: row.ios_bundle_id }
      : undefined,
    android: row.android_enabled && row.android_package_name
      ? {
          enabled: true,
          packageName: row.android_package_name,
          categories: row.android_categories ?? ['System'],
          license: row.android_license ?? undefined,
          sourceCodeUrl: row.android_source_code_url ?? undefined,
        }
      : undefined,
  };
}

export async function listAppsFromDb(): Promise<AppDefinition[]> {
  const { rows } = await pool.query<DbAppRow>(
    `SELECT slug, name, developer_name, subtitle, description, icon_url, tint_color,
            screenshot_urls, ios_enabled, ios_bundle_id, android_enabled,
            android_package_name, android_categories, android_license, android_source_code_url
     FROM apps
     ORDER BY created_at ASC`
  );
  return rows.map(mapRow);
}

export async function getAppFromDb(slug: string): Promise<AppDefinition | null> {
  const { rows } = await pool.query<DbAppRow>(
    `SELECT slug, name, developer_name, subtitle, description, icon_url, tint_color,
            screenshot_urls, ios_enabled, ios_bundle_id, android_enabled,
            android_package_name, android_categories, android_license, android_source_code_url
     FROM apps
     WHERE slug = $1`,
    [slug]
  );
  return rows[0] ? mapRow(rows[0]) : null;
}
