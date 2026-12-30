import argon2 from 'argon2';
import { FastifyInstance } from 'fastify';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import yaml from 'js-yaml';
import { generateApiKey } from '../auth/apiKey.js';
import { requireAdminSession } from '../auth/session.js';
import { env, getConfigStatus, getStoreConfig, loadStoreConfig } from '../config.js';
import { listAppsFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { rebuildAltstoreIndex } from '../services/altstore.js';
import { enqueueFdroidUpdate, getFdroidStatus, syncFdroidConfig, syncFdroidMetadata } from '../services/fdroid.js';
import { getLocalReleasePath } from '../services/releasePaths.js';
import { syncScoopBucket } from '../services/scoop.js';
import { processReleaseUpload, ReleaseUploadError } from '../services/releases.js';
import { getSchedulerState, refreshAllRepos, setSchedulerInterval } from '../services/scheduler.js';
import { getButlerStatus, pushReleaseToItch, setButlerApiKey } from '../services/butler.js';
import {
  getBuildsForRelease,
  linuxToolStatus,
  writeFlatpakMetadataFiles,
  rebuildAllLinuxBuilds,
  rebuildLinuxBuilds,
} from '../services/linuxBuilds.js';
import { Platform } from '../types.js';

export async function adminRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.addHook('preHandler', requireAdminSession);

  fastify.put<{
    Body: {
      currentPassword?: string;
      newUsername?: string;
      newPassword?: string;
    };
  }>('/api/admin/credentials', async (request, reply) => {
    const { currentPassword, newUsername, newPassword } = request.body ?? {};
    if (!currentPassword) {
      return reply.code(400).send({ error: 'Current password is required' });
    }

    const userId = request.adminUser!.id;
    const userRes = await pool.query<{ id: number; username: string; password_hash: string }>(
      'SELECT id, username, password_hash FROM admin_users WHERE id = $1',
      [userId]
    );

    if (userRes.rowCount === 0) {
      return reply.code(404).send({ error: 'Admin user not found' });
    }

    const admin = userRes.rows[0];
    const valid = await argon2.verify(admin.password_hash, currentPassword);
    if (!valid) {
      return reply.code(401).send({ error: 'Invalid current password' });
    }

    let updatedUsername = admin.username;
    let updatedHash = admin.password_hash;

    if (newUsername && newUsername.trim() && newUsername.trim() !== admin.username) {
      updatedUsername = newUsername.trim();
      const existing = await pool.query('SELECT id FROM admin_users WHERE username = $1 AND id != $2', [updatedUsername, userId]);
      if ((existing.rowCount ?? 0) > 0) {
        return reply.code(400).send({ error: 'Username is already taken' });
      }
    }

    if (newPassword && newPassword.trim()) {
      if (newPassword.length < 6) {
        return reply.code(400).send({ error: 'New password must be at least 6 characters' });
      }
      updatedHash = await argon2.hash(newPassword);
    }

    await pool.query(
      'UPDATE admin_users SET username = $1, password_hash = $2 WHERE id = $3',
      [updatedUsername, updatedHash, userId]
    );

    return { ok: true, user: { id: userId, username: updatedUsername } };
  });

  fastify.get('/api/admin/keys', async () => {
    const { rows } = await pool.query(
      `SELECT id, name, key_prefix, allowed_app_slugs, allowed_platforms,
              last_used_at, revoked_at, created_at
       FROM api_keys
       ORDER BY created_at DESC`
    );
    return { keys: rows };
  });

  fastify.post<{
    Body: {
      name?: string;
      allowedAppSlugs?: string[];
      allowedPlatforms?: Platform[];
    };
  }>('/api/admin/keys', async (request, reply) => {
    const name = request.body?.name?.trim();
    if (!name) {
      return reply.code(400).send({ error: 'Key name is required' });
    }

    const allowedAppSlugs =
      Array.isArray(request.body?.allowedAppSlugs) && request.body.allowedAppSlugs.length > 0
        ? request.body.allowedAppSlugs
        : ['*'];

    const VALID_PLATFORMS: Platform[] = ['ios', 'android', 'windows', 'macos', 'linux'];
    const allowedPlatforms =
      Array.isArray(request.body?.allowedPlatforms) && request.body.allowedPlatforms.length > 0
        ? request.body.allowedPlatforms.filter((p): p is Platform => VALID_PLATFORMS.includes(p))
        : VALID_PLATFORMS;

    if (allowedPlatforms.length === 0) {
      return reply.code(400).send({ error: `At least one valid platform (${VALID_PLATFORMS.join(', ')}) is required` });
    }

    const { rawKey, keyPrefix, keyHash } = generateApiKey();

    const { rows } = await pool.query(
      `INSERT INTO api_keys (name, key_prefix, key_hash, allowed_app_slugs, allowed_platforms)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, key_prefix, allowed_app_slugs, allowed_platforms, created_at`,
      [name, keyPrefix, keyHash, allowedAppSlugs, allowedPlatforms]
    );

    return reply.code(201).send({
      key: rows[0],
      rawKey,
    });
  });

  fastify.delete<{ Params: { id: string } }>('/api/admin/keys/:id', async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: 'Invalid key ID' });
    }

    const result = await pool.query(
      `UPDATE api_keys SET revoked_at = NOW()
       WHERE id = $1 AND revoked_at IS NULL
       RETURNING id`,
      [id]
    );

    if (result.rowCount === 0) {
      return reply.code(404).send({ error: 'API key not found or already revoked' });
    }

    return { ok: true };
  });

  fastify.delete<{ Params: { id: string } }>('/api/admin/keys/:id/destroy', async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: 'Invalid key ID' });
    }
    const result = await pool.query('DELETE FROM api_keys WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) {
      return reply.code(404).send({ error: 'API key not found' });
    }
    return { ok: true };
  });

  fastify.get('/api/admin/releases', async () => {
    const { rows } = await pool.query(
      `SELECT id, app_slug, platform, version, version_code, title, description,
              min_os_version, file_name, file_size, sha256, external_url, created_at
       FROM releases
       ORDER BY created_at DESC
       LIMIT 100`
    );
    return { releases: rows };
  });

  fastify.put<{
    Params: { id: string };
    Body: {
      version?: string;
      versionCode?: number | null;
      title?: string;
      description?: string;
      minOsVersion?: string | null;
    };
  }>('/api/admin/releases/:id', async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: 'Invalid release ID' });
    }

    const { rows: existingRows } = await pool.query(
      'SELECT id, platform, version, version_code, title, description, min_os_version FROM releases WHERE id = $1',
      [id]
    );
    const existing = existingRows[0];
    if (!existing) {
      return reply.code(404).send({ error: 'Release not found' });
    }

    const b = request.body || {};
    const version = b.version !== undefined ? b.version.trim() : existing.version;
    if (!version) {
      return reply.code(400).send({ error: 'Version cannot be empty' });
    }
    const versionCode =
      b.versionCode !== undefined ? b.versionCode : existing.version_code;
    const title = b.title !== undefined ? b.title.trim() : existing.title;
    const description =
      b.description !== undefined ? b.description : existing.description;
    const minOsVersion =
      b.minOsVersion !== undefined ? b.minOsVersion?.trim() || null : existing.min_os_version;

    const { rows } = await pool.query(
      `UPDATE releases
       SET version = $1, version_code = $2, title = $3, description = $4, min_os_version = $5
       WHERE id = $6
       RETURNING id, app_slug, platform, version, version_code, title, description,
                 min_os_version, file_name, file_size, sha256, external_url, created_at`,
      [version, versionCode, title, description, minOsVersion, id]
    );

    if (existing.platform === 'ios') {
      await rebuildAltstoreIndex();
    } else if (existing.platform === 'windows') {
      await syncScoopBucket();
    } else if (existing.platform === 'android') {
      await syncFdroidMetadata();
      enqueueFdroidUpdate();
    }

    return { ok: true, release: rows[0] };
  });

  fastify.post<{ Params: { id: string } }>(
    '/api/admin/releases/:id/artifact',
    async (request, reply) => {
      const id = Number(request.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.code(400).send({ error: 'Invalid release ID' });
      }

      const { rows: existingRows } = await pool.query(
        'SELECT id, app_slug, platform, version, file_name FROM releases WHERE id = $1',
        [id]
      );
      const existing = existingRows[0];
      if (!existing) {
        return reply.code(404).send({ error: 'Release not found' });
      }

      let tempFilePath: string | null = null;
      let uploadedFileName = '';
      let externalUrl = '';
      let sha256 = '';
      let fileSize = 0;

      const tmpDir = path.join(env.dataDir, 'tmp');
      await fs.mkdir(tmpDir, { recursive: true });

      try {
        if (request.isMultipart()) {
          for await (const part of request.parts()) {
            if (part.type === 'file') {
              uploadedFileName = part.filename || '';
              tempFilePath = path.join(tmpDir, `replace-${crypto.randomUUID()}.bin`);
              const hash = crypto.createHash('sha256');
              const ws = fsSync.createWriteStream(tempFilePath);
              part.file.on('data', (chunk: Buffer) => hash.update(chunk));
              await pipeline(part.file, ws);
              sha256 = hash.digest('hex');
              fileSize = (await fs.stat(tempFilePath)).size;
            } else if (part.fieldname === 'externalUrl') {
              externalUrl = String(part.value ?? '').trim();
            }
          }
        } else if (request.body && typeof request.body === 'object') {
          const body = request.body as Record<string, unknown>;
          if (typeof body.externalUrl === 'string') {
            externalUrl = body.externalUrl.trim();
          }
        }

        if (!tempFilePath && !externalUrl) {
          return reply.code(400).send({ error: 'Provide either a file or an externalUrl' });
        }

        let finalFileName = existing.file_name;
        if (tempFilePath) {
          finalFileName = path.basename(uploadedFileName || existing.file_name);
          const destDir = path.dirname(getLocalReleasePath(existing));
          await fs.mkdir(destDir, { recursive: true });
          await fs.rename(tempFilePath, path.join(destDir, finalFileName));
          tempFilePath = null;
        } else if (externalUrl) {
          const parsed = new URL(externalUrl);
          finalFileName = path.basename(parsed.pathname) || existing.file_name;
          const resp = await fetch(externalUrl, { redirect: 'follow' });
          if (!resp.ok || !resp.body) {
            return reply.code(400).send({ error: `External URL returned HTTP ${resp.status}` });
          }
          const hash = crypto.createHash('sha256');
          const chunks: Buffer[] = [];
          for await (const chunk of resp.body as unknown as AsyncIterable<Uint8Array>) {
            const buf = Buffer.from(chunk);
            hash.update(buf);
            chunks.push(buf);
            fileSize += buf.length;
          }
          sha256 = hash.digest('hex');
          if (existing.platform === 'android') {
            await fs.mkdir(path.join(env.fdroidDir, 'repo'), { recursive: true });
            await fs.writeFile(
              path.join(env.fdroidDir, 'repo', finalFileName),
              Buffer.concat(chunks)
            );
          }
        }

        const { rows } = await pool.query(
          `UPDATE releases
           SET file_name = $1, file_size = $2, sha256 = $3, external_url = $4
           WHERE id = $5
           RETURNING id, app_slug, platform, version, file_name, file_size, sha256, external_url`,
          [finalFileName, String(fileSize), sha256, externalUrl || null, id]
        );

        if (existing.platform === 'ios') {
          await rebuildAltstoreIndex();
        } else if (existing.platform === 'windows') {
          await syncScoopBucket();
        } else if (existing.platform === 'android') {
          await syncFdroidMetadata();
          enqueueFdroidUpdate();
        }

        return { ok: true, release: rows[0] };
      } finally {
        if (tempFilePath) {
          await fs.unlink(tempFilePath).catch(() => {});
        }
      }
    }
  );

  fastify.delete<{ Params: { id: string } }>('/api/admin/releases/:id', async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: 'Invalid release ID' });
    }

    const { rows } = await pool.query(
      'DELETE FROM releases WHERE id = $1 RETURNING id, platform',
      [id]
    );
    if (rows.length === 0) {
      return reply.code(404).send({ error: 'Release not found' });
    }

    if (rows[0].platform === 'ios') {
      await rebuildAltstoreIndex();
    } else if (rows[0].platform === 'windows') {
      await syncScoopBucket();
    } else if (rows[0].platform === 'android') {
      await syncFdroidMetadata();
      enqueueFdroidUpdate();
    }

    return { ok: true };
  });

  // --- Linux format conversion ---
  fastify.get('/api/admin/linux/status', async () => {
    return { tools: await linuxToolStatus() };
  });

  fastify.get<{ Params: { id: string } }>(
    '/api/admin/releases/:id/linux-builds',
    async (request, reply) => {
      const id = Number(request.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.code(400).send({ error: 'Invalid release ID' });
      }
      return { builds: await getBuildsForRelease(id) };
    }
  );

  fastify.post<{ Params: { id: string } }>(
    '/api/admin/releases/:id/rebuild-linux',
    async (request, reply) => {
      const id = Number(request.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.code(400).send({ error: 'Invalid release ID' });
      }
      try {
        const builds = await rebuildLinuxBuilds(id);
        return { ok: true, builds };
      } catch (err) {
        return reply.code(400).send({
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  );

  fastify.post('/api/admin/linux/rebuild-all', async () => {
    return { ok: true, ...(await rebuildAllLinuxBuilds()) };
  });

  fastify.post('/api/admin/uploads', async (request, reply) => {
    const file = await request.file();
    if (!file) {
      return reply.code(400).send({ error: 'No file uploaded' });
    }

    const ext = path.extname(file.filename || '').toLowerCase() || '.png';
    const allowed = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg']);
    if (!allowed.has(ext)) {
      file.file.resume();
      return reply.code(400).send({ error: 'Unsupported image format' });
    }

    const uploadsDir = path.join(env.dataDir, 'public', 'uploads');
    await fs.mkdir(uploadsDir, { recursive: true });

    const filename = `${crypto.randomUUID()}${ext}`;
    const targetPath = path.join(uploadsDir, filename);
    await pipeline(file.file, fsSync.createWriteStream(targetPath));

    const config = getStoreConfig();
    return reply.code(201).send({
      url: `${config.baseUrl}/uploads/${filename}`,
      filename,
    });
  });

  fastify.post('/api/admin/releases', async (request, reply) => {
    try {
      const result = await processReleaseUpload(request);
      if (result.linuxConversion?.builds?.some((b) => b.format === 'flatpak' && b.status === 'ready')) {
        await writeFlatpakMetadataFiles();
      }
      return reply.code(201).send(result);
    } catch (err) {
      if (err instanceof ReleaseUploadError) {
        return reply.code(err.statusCode).send({ error: err.message });
      }
      throw err;
    }
  });

  fastify.get('/api/admin/status', async () => {
    const dbApps = await listAppsFromDb();
    let altstoreUpdatedAt: string | null = null;
    try {
      const stat = await fs.stat(path.join(env.altstoreDir, 'index.json'));
      altstoreUpdatedAt = stat.mtime.toISOString();
    } catch {
      altstoreUpdatedAt = null;
    }
    return {
      config: { ...getConfigStatus(), appCount: dbApps.length },
      altstore: { ready: Boolean(altstoreUpdatedAt), lastUpdatedAt: altstoreUpdatedAt },
      fdroid: getFdroidStatus(),
      linux: { tools: await linuxToolStatus() },
      scheduler: getSchedulerState(),
    };
  });

  fastify.get('/api/admin/apps', async () => {
    const apps = await listAppsFromDb();
    return { apps };
  });

  fastify.post<{
    Body: {
      slug?: string;
      name?: string;
      developerName?: string;
      subtitle?: string;
      description?: string;
      iconUrl?: string;
      tintColor?: string;
      screenshotUrls?: string[];
      iosEnabled?: boolean;
      iosBundleId?: string;
      androidEnabled?: boolean;
      androidPackageName?: string;
      androidCategories?: string[];
      androidLicense?: string;
      androidSourceCodeUrl?: string;
      windowsEnabled?: boolean;
      windowsBin?: string;
      macosEnabled?: boolean;
      macosCaskToken?: string;
      macosAppName?: string;
      linuxEnabled?: boolean;
      linuxPackageName?: string;
      linuxArch?: string;
      linuxFlatpakId?: string;
      linuxFlatpakRuntime?: string;
      linuxFlatpakRuntimeVersion?: string;
      linuxFlatpakSdk?: string;
      linuxFlatpakBranch?: string;
      linuxExecutable?: string;
      linuxSummary?: string;
      linuxDebDepends?: string;
      linuxCategories?: string[];
      linuxFinishArgs?: string[];
      youtubeTrailers?: string[];
    };
  }>('/api/admin/apps', async (request, reply) => {
    const b = request.body ?? {};
    const slug = b.slug?.trim().toLowerCase().replace(/[^a-z0-9-_]/g, '-');
    const name = b.name?.trim();
    const developerName = b.developerName?.trim();

    if (!slug || !name || !developerName) {
      return reply.code(400).send({ error: 'slug, name, and developerName are required' });
    }

    const screenshotUrls = Array.isArray(b.screenshotUrls)
      ? b.screenshotUrls.map((s) => s.trim()).filter(Boolean)
      : [];
    const androidCategories =
      Array.isArray(b.androidCategories) && b.androidCategories.length > 0
        ? b.androidCategories.map((c) => c.trim()).filter(Boolean)
        : ['System'];

    await pool.query(
      `INSERT INTO apps (
         slug, name, developer_name, subtitle, description, icon_url, tint_color, screenshot_urls,
         ios_enabled, ios_bundle_id, android_enabled, android_package_name,
         android_categories, android_license, android_source_code_url,
         windows_enabled, windows_bin, macos_enabled, macos_cask_token, macos_app_name,
         linux_enabled, linux_package_name, linux_arch,
         linux_flatpak_id, linux_flatpak_runtime, linux_flatpak_runtime_version,
         linux_flatpak_sdk, linux_flatpak_branch, linux_executable, linux_summary,
         linux_deb_depends, linux_categories, linux_finish_args, youtube_trailers
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23,
               $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34)
       ON CONFLICT (slug) DO UPDATE SET
         name = EXCLUDED.name,
         developer_name = EXCLUDED.developer_name,
         subtitle = EXCLUDED.subtitle,
         description = EXCLUDED.description,
         icon_url = EXCLUDED.icon_url,
         tint_color = EXCLUDED.tint_color,
         screenshot_urls = EXCLUDED.screenshot_urls,
         ios_enabled = EXCLUDED.ios_enabled,
         ios_bundle_id = EXCLUDED.ios_bundle_id,
         android_enabled = EXCLUDED.android_enabled,
         android_package_name = EXCLUDED.android_package_name,
         android_categories = EXCLUDED.android_categories,
         android_license = EXCLUDED.android_license,
         android_source_code_url = EXCLUDED.android_source_code_url,
         windows_enabled = EXCLUDED.windows_enabled,
         windows_bin = EXCLUDED.windows_bin,
         macos_enabled = EXCLUDED.macos_enabled,
         macos_cask_token = EXCLUDED.macos_cask_token,
         macos_app_name = EXCLUDED.macos_app_name,
         linux_enabled = EXCLUDED.linux_enabled,
         linux_package_name = EXCLUDED.linux_package_name,
         linux_arch = EXCLUDED.linux_arch,
         linux_flatpak_id = EXCLUDED.linux_flatpak_id,
         linux_flatpak_runtime = EXCLUDED.linux_flatpak_runtime,
         linux_flatpak_runtime_version = EXCLUDED.linux_flatpak_runtime_version,
         linux_flatpak_sdk = EXCLUDED.linux_flatpak_sdk,
         linux_flatpak_branch = EXCLUDED.linux_flatpak_branch,
         linux_executable = EXCLUDED.linux_executable,
         linux_summary = EXCLUDED.linux_summary,
         linux_deb_depends = EXCLUDED.linux_deb_depends,
         linux_categories = EXCLUDED.linux_categories,
         linux_finish_args = EXCLUDED.linux_finish_args,
          youtube_trailers = EXCLUDED.youtube_trailers`,
      [
        slug,
        name,
        developerName,
        b.subtitle?.trim() || '',
        b.description?.trim() || '',
        b.iconUrl?.trim() || '',
        b.tintColor?.trim() || null,
        screenshotUrls,
        Boolean(b.iosEnabled),
        b.iosBundleId?.trim() || null,
        Boolean(b.androidEnabled),
        b.androidPackageName?.trim() || null,
        androidCategories,
        b.androidLicense?.trim() || null,
        b.androidSourceCodeUrl?.trim() || null,
        Boolean((b as Record<string, unknown>).windowsEnabled),
        typeof (b as Record<string, unknown>).windowsBin === 'string'
          ? ((b as Record<string, unknown>).windowsBin as string).trim() || null
          : null,
        Boolean((b as Record<string, unknown>).macosEnabled),
        typeof (b as Record<string, unknown>).macosCaskToken === 'string'
          ? ((b as Record<string, unknown>).macosCaskToken as string).trim() || null
          : null,
        typeof (b as Record<string, unknown>).macosAppName === 'string'
          ? ((b as Record<string, unknown>).macosAppName as string).trim() || null
          : null,
        Boolean((b as Record<string, unknown>).linuxEnabled),
        typeof (b as Record<string, unknown>).linuxPackageName === 'string'
          ? ((b as Record<string, unknown>).linuxPackageName as string).trim() || null
          : null,
        typeof b.linuxArch === 'string' ? b.linuxArch.trim() || 'amd64' : 'amd64',
        b.linuxFlatpakId?.trim() || null,
        b.linuxFlatpakRuntime?.trim() || 'org.freedesktop.Platform',
        b.linuxFlatpakRuntimeVersion?.trim() || '24.08',
        b.linuxFlatpakSdk?.trim() || 'org.freedesktop.Sdk',
        b.linuxFlatpakBranch?.trim() || 'stable',
        b.linuxExecutable?.trim() || null,
        b.linuxSummary?.trim() || null,
        b.linuxDebDepends?.trim() || null,
        Array.isArray(b.linuxCategories) && b.linuxCategories.length > 0
          ? b.linuxCategories.map((c) => c.trim()).filter(Boolean)
          : ['Utility'],
        Array.isArray(b.linuxFinishArgs)
          ? b.linuxFinishArgs.map((arg) => arg.trim()).filter(Boolean)
          : ['--share=network', '--socket=x11', '--socket=wayland', '--filesystem=home'],
        Array.isArray(b.youtubeTrailers)
          ? b.youtubeTrailers.map((t) => t.trim()).filter(Boolean)
          : [],
      ]
    );

    await rebuildAltstoreIndex();
    await syncFdroidMetadata();
    await writeFlatpakMetadataFiles();
    return reply.code(201).send({ ok: true, slug });
  });

  fastify.delete<{ Params: { slug: string } }>('/api/admin/apps/:slug', async (request, reply) => {
    const result = await pool.query('DELETE FROM apps WHERE slug = $1 RETURNING slug', [
      request.params.slug,
    ]);
    if (result.rowCount === 0) {
      return reply.code(404).send({ error: 'App not found' });
    }
    await rebuildAltstoreIndex();
    return { ok: true };
  });

  fastify.delete<{ Params: { slug: string } }>('/api/admin/apps/:slug/itch', async (request, reply) => {
    const result = await pool.query(
      'UPDATE apps SET itch_target = NULL WHERE slug = $1 RETURNING slug',
      [request.params.slug]
    );
    if (result.rowCount === 0) {
      return reply.code(404).send({ error: 'App not found' });
    }
    return { ok: true };
  });

  fastify.get('/api/admin/config', async () => {
    return { config: getStoreConfig() };
  });

  fastify.put<{
    Body: {
      baseUrl?: string;
      storeName?: string;
      storeSubtitle?: string;
      storeDescription?: string;
      storeIconUrl?: string;
      storeHeaderUrl?: string;
      tintColor?: string;
      altstoreIdentifier?: string;
      socials?: Array<{ label: string; url: string; icon?: 'github' | 'twitter' | 'discord' | 'telegram' | 'web' }>;
    };
  }>('/api/admin/config', async (request) => {
    const current = getStoreConfig();
    const b = request.body ?? {};
    const updated = {
      baseUrl: b.baseUrl?.trim() || current.baseUrl,
      storeName: b.storeName?.trim() || current.storeName,
      storeSubtitle: b.storeSubtitle?.trim() ?? current.storeSubtitle,
      storeDescription: b.storeDescription?.trim() ?? current.storeDescription,
      storeIconUrl: b.storeIconUrl?.trim() ?? current.storeIconUrl,
      storeHeaderUrl: b.storeHeaderUrl?.trim() ?? current.storeHeaderUrl ?? '',
      tintColor: b.tintColor?.trim() || current.tintColor || '#4F46E5',
      altstoreIdentifier: b.altstoreIdentifier?.trim() || current.altstoreIdentifier,
      socials: b.socials ?? current.socials ?? [],
      apps: current.apps,
    };

    const tmpPath = `${env.configPath}.tmp`;
    await fs.writeFile(tmpPath, yaml.dump(updated, { lineWidth: 120 }), 'utf8');
    await fs.rename(tmpPath, env.configPath);

    const reloaded = loadStoreConfig();
    await rebuildAltstoreIndex();
    await syncFdroidConfig(reloaded);
    await writeFlatpakMetadataFiles();
    return { ok: true, config: reloaded };
  });

  fastify.post('/api/admin/config/reload', async () => {
    const config = loadStoreConfig();
    const altstore = await rebuildAltstoreIndex();
    await syncFdroidMetadata(config);
    await writeFlatpakMetadataFiles();
    return { ok: true, config: getConfigStatus(), altstore };
  });

  fastify.post('/api/admin/rebuild/altstore', async () => {
    const result = await rebuildAltstoreIndex();
    return { ok: true, ...result };
  });

  fastify.post('/api/admin/rebuild/fdroid', async () => {
    await enqueueFdroidUpdate();
    return { ok: true, fdroid: getFdroidStatus() };
  });

  fastify.post('/api/admin/rebuild/all', async () => {
    return refreshAllRepos();
  });

  fastify.put<{ Body: { intervalMinutes?: number } }>('/api/admin/scheduler', async (request, reply) => {
    const intervalMinutes = Number(request.body?.intervalMinutes);
    if (!Number.isFinite(intervalMinutes) || intervalMinutes < 0) {
      return reply.code(400).send({ error: 'intervalMinutes must be a non-negative number' });
    }
    const scheduler = await setSchedulerInterval(intervalMinutes);
    return { ok: true, scheduler };
  });

  // --- News (AltStore & Web) ---
  fastify.get('/api/admin/news', async () => {
    const { rows } = await pool.query(
      `SELECT id, identifier, title, caption, content, date, tint_color, image_url, url, app_slug, notify, created_at
       FROM news
       ORDER BY date DESC, created_at DESC`
    );
    return { news: rows };
  });

  fastify.post<{
    Body: {
      identifier?: string;
      title?: string;
      caption?: string;
      content?: string;
      date?: string;
      tintColor?: string;
      imageUrl?: string;
      url?: string;
      appSlug?: string;
      notify?: boolean;
    };
  }>('/api/admin/news', async (request, reply) => {
    const config = getStoreConfig();
    const b = request.body || {};
    const title = b.title?.trim();
    const caption = b.caption?.trim();
    const content = b.content?.trim() || null;
    const identifier = b.identifier?.trim() || crypto.randomUUID().replace(/-/g, '');
    const date = b.date?.trim() || new Date().toISOString().slice(0, 10);
    const url = b.url?.trim() || `${config.baseUrl}/news/${identifier}`;

    if (!title || !caption) {
      return reply.code(400).send({ error: 'title and caption are required' });
    }

    const { rows } = await pool.query(
      `INSERT INTO news (identifier, title, caption, content, date, tint_color, image_url, url, app_slug, notify)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (identifier) DO UPDATE SET
         title = EXCLUDED.title,
         caption = EXCLUDED.caption,
         content = EXCLUDED.content,
         date = EXCLUDED.date,
         tint_color = EXCLUDED.tint_color,
         image_url = EXCLUDED.image_url,
         url = EXCLUDED.url,
         app_slug = EXCLUDED.app_slug,
         notify = EXCLUDED.notify
       RETURNING id, identifier, title, caption, content, date, tint_color, image_url, url, app_slug, notify, created_at`,
      [
        identifier,
        title,
        caption,
        content,
        date,
        b.tintColor?.trim() || null,
        b.imageUrl?.trim() || null,
        url,
        b.appSlug?.trim() || null,
        Boolean(b.notify),
      ]
    );

    await rebuildAltstoreIndex();
    return reply.code(201).send({ ok: true, item: rows[0] });
  });

  fastify.delete<{ Params: { id: string } }>('/api/admin/news/:id', async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return reply.code(400).send({ error: 'Invalid news ID' });
    }
    const result = await pool.query('DELETE FROM news WHERE id = $1 RETURNING id', [id]);
    if (result.rowCount === 0) {
      return reply.code(404).send({ error: 'News item not found' });
    }
    await rebuildAltstoreIndex();
    return { ok: true };
  });

  // --- itch.io Butler ---
  fastify.get('/api/admin/butler/status', async () => {
    return getButlerStatus();
  });

  fastify.put<{ Body: { apiKey?: string } }>('/api/admin/butler/config', async (request, reply) => {
    const apiKey = request.body?.apiKey?.trim();
    if (!apiKey) {
      return reply.code(400).send({ error: 'apiKey is required' });
    }
    await setButlerApiKey(apiKey);
    return { ok: true, configured: true };
  });

  fastify.post<{
    Body: { releaseId?: number; target?: string; channel?: string };
  }>('/api/admin/butler/push', async (request, reply) => {
    const releaseId = Number(request.body?.releaseId);
    if (!Number.isInteger(releaseId) || releaseId <= 0) {
      return reply.code(400).send({ error: 'releaseId is required' });
    }
    try {
      const result = await pushReleaseToItch(
        releaseId,
        request.body?.target,
        request.body?.channel
      );
      return { ok: true, ...result };
    } catch (err) {
      return reply.code(400).send({
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });
}
