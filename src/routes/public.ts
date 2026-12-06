import { FastifyInstance } from 'fastify';
import QRCode from 'qrcode';
import { getStoreConfig } from '../config.js';
import { listAppsFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { ReleaseRecord } from '../types.js';

export async function publicRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/health', async () => {
    await pool.query('SELECT 1');
    return { status: 'ok' };
  });

  fastify.get('/api/public/fdroid-qr.svg', async (_request, reply) => {
    const config = getStoreConfig();
    const fdroidUrl = `${config.baseUrl}/fdroid/repo`;
    const svg = await QRCode.toString(fdroidUrl, {
      type: 'svg',
      margin: 1,
      width: 240,
      color: { dark: '#000000', light: '#ffffff' },
    });
    return reply.type('image/svg+xml').send(svg);
  });

  fastify.get('/api/public/catalog', async () => {
    const config = getStoreConfig();
    const dbApps = await listAppsFromDb();

    const { rows: latestReleases } = await pool.query<ReleaseRecord>(
      `SELECT DISTINCT ON (app_slug, platform)
              id, app_slug, platform, version, version_code, title, description,
              min_os_version, file_name, file_size, sha256, created_at
       FROM releases
       ORDER BY app_slug, platform, created_at DESC`
    );

    const releaseMap = new Map<string, ReleaseRecord>();
    for (const rel of latestReleases) {
      releaseMap.set(`${rel.app_slug}:${rel.platform}`, rel);
    }

    const apps = dbApps.map((app) => ({
      slug: app.slug,
      name: app.name,
      developerName: app.developerName,
      subtitle: app.subtitle,
      description: app.description,
      iconUrl: app.iconUrl,
      tintColor: app.tintColor ?? config.tintColor ?? '#4F46E5',
      ios: app.ios?.enabled
        ? {
            bundleIdentifier: app.ios.bundleIdentifier,
            latest: releaseMap.get(`${app.slug}:ios`) ?? null,
          }
        : null,
      android: app.android?.enabled
        ? {
            packageName: app.android.packageName,
            license: app.android.license ?? null,
            sourceCodeUrl: app.android.sourceCodeUrl ?? null,
            latest: releaseMap.get(`${app.slug}:android`) ?? null,
          }
        : null,
    }));

    return {
      store: {
        baseUrl: config.baseUrl,
        name: config.storeName,
        subtitle: config.storeSubtitle,
        description: config.storeDescription,
        iconUrl: config.storeIconUrl,
        headerUrl: config.storeHeaderUrl || null,
        tintColor: config.tintColor ?? '#4F46E5',
        altstoreUrl: `${config.baseUrl}/altstore/index.json`,
        fdroidUrl: `${config.baseUrl}/fdroid/repo`,
      },
      apps,
    };
  });
}
