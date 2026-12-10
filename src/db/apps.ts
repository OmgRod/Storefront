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
  windows_enabled: boolean;
  windows_bin: string | null;
  macos_enabled: boolean;
  macos_cask_token: string | null;
  macos_app_name: string | null;
  linux_enabled: boolean;
  linux_package_name: string | null;
  linux_arch: string | null;
  linux_flatpak_id: string | null;
  linux_flatpak_runtime: string | null;
  linux_flatpak_runtime_version: string | null;
  linux_flatpak_sdk: string | null;
  linux_flatpak_branch: string | null;
  linux_executable: string | null;
  linux_summary: string | null;
  linux_deb_depends: string | null;
  linux_categories: string[] | null;
  linux_finish_args: string[] | null;
  youtube_trailers: string[] | null;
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
    windows: row.windows_enabled
      ? {
          enabled: true,
          bin: row.windows_bin ?? undefined,
        }
      : undefined,
    macos: row.macos_enabled
      ? {
          enabled: true,
          caskToken: row.macos_cask_token ?? undefined,
          appName: row.macos_app_name ?? undefined,
        }
      : undefined,
    linux: row.linux_enabled
      ? {
          enabled: true,
          packageName: row.linux_package_name ?? undefined,
          arch: row.linux_arch ?? 'amd64',
          flatpakId: row.linux_flatpak_id ?? undefined,
          flatpakRuntime: row.linux_flatpak_runtime ?? 'org.freedesktop.Platform',
          flatpakRuntimeVersion: row.linux_flatpak_runtime_version ?? '24.08',
          flatpakSdk: row.linux_flatpak_sdk ?? 'org.freedesktop.Sdk',
          flatpakBranch: row.linux_flatpak_branch ?? 'stable',
          executable: row.linux_executable ?? undefined,
          summary: row.linux_summary ?? undefined,
          debDepends: row.linux_deb_depends ?? undefined,
          categories: row.linux_categories ?? ['Utility'],
          finishArgs: row.linux_finish_args ?? [],
        }
      : undefined,
    youtubeTrailers: row.youtube_trailers ?? [],
  };
}

export async function listAppsFromDb(): Promise<AppDefinition[]> {
  const { rows } = await pool.query<DbAppRow>(
    `SELECT slug, name, developer_name, subtitle, description, icon_url, tint_color,
            screenshot_urls, ios_enabled, ios_bundle_id, android_enabled,
            android_package_name, android_categories, android_license, android_source_code_url,
            windows_enabled, windows_bin, macos_enabled, macos_cask_token, macos_app_name,
            linux_enabled, linux_package_name, linux_arch,
            linux_flatpak_id, linux_flatpak_runtime, linux_flatpak_runtime_version,
            linux_flatpak_sdk, linux_flatpak_branch, linux_executable,
            linux_summary, linux_deb_depends, linux_categories, linux_finish_args, youtube_trailers
     FROM apps
     ORDER BY created_at ASC`
  );
  return rows.map(mapRow);
}

export async function getAppFromDb(slug: string): Promise<AppDefinition | null> {
  const { rows } = await pool.query<DbAppRow>(
    `SELECT slug, name, developer_name, subtitle, description, icon_url, tint_color,
            screenshot_urls, ios_enabled, ios_bundle_id, android_enabled,
            android_package_name, android_categories, android_license, android_source_code_url,
            windows_enabled, windows_bin, macos_enabled, macos_cask_token, macos_app_name,
            linux_enabled, linux_package_name, linux_arch,
            linux_flatpak_id, linux_flatpak_runtime, linux_flatpak_runtime_version,
            linux_flatpak_sdk, linux_flatpak_branch, linux_executable,
            linux_summary, linux_deb_depends, linux_categories, linux_finish_args, youtube_trailers
     FROM apps
     WHERE slug = $1`,
    [slug]
  );
  return rows[0] ? mapRow(rows[0]) : null;
}
