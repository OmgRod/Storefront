import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { FastifyRequest } from 'fastify';
import { env, getStoreConfig } from '../config.js';
import { getAppFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { ApiKeyRecord, Platform } from '../types.js';
import { rebuildAltstoreIndex } from './altstore.js';
import { enqueueFdroidUpdate, syncFdroidMetadata } from './fdroid.js';

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export class ReleaseUploadError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

export async function processReleaseUpload(
  request: FastifyRequest,
  apiKey?: ApiKeyRecord
) {
  const fields: Record<string, string> = {};
  let tempFilePath: string | null = null;
  let sha256 = '';
  let fileSize = 0;

  const tmpDir = path.join(env.dataDir, 'tmp');
  await fsp.mkdir(tmpDir, { recursive: true });

  try {
    const parts = request.parts();
    for await (const part of parts) {
      if (part.type === 'file') {
        if (tempFilePath) {
          part.file.resume();
          continue;
        }
        const tmpName = `upload-${crypto.randomUUID()}.bin`;
        tempFilePath = path.join(tmpDir, tmpName);

        const hash = crypto.createHash('sha256');
        const writeStream = fs.createWriteStream(tempFilePath);
        part.file.on('data', (chunk: Buffer) => hash.update(chunk));

        await pipeline(part.file, writeStream);
        sha256 = hash.digest('hex');
        const stat = await fsp.stat(tempFilePath);
        fileSize = stat.size;
      } else {
        fields[part.fieldname] = String(part.value ?? '').trim();
      }
    }

    if (!tempFilePath) {
      throw new ReleaseUploadError(400, 'Missing required file field');
    }

    const appSlug = fields.appSlug;
    const platform = fields.platform as Platform;
    const version = fields.version;
    const title = fields.title || `${appSlug} ${version}`;
    const description = fields.description || '';
    const minOsVersion = fields.minOsVersion || null;
    const versionCode = fields.versionCode ? Number(fields.versionCode) : null;

    if (!appSlug || !platform || !version) {
      throw new ReleaseUploadError(400, 'Missing required fields: appSlug, platform, version');
    }
    if (platform !== 'ios' && platform !== 'android') {
      throw new ReleaseUploadError(400, 'platform must be "ios" or "android"');
    }
    if (versionCode !== null && (!Number.isInteger(versionCode) || versionCode < 0)) {
      throw new ReleaseUploadError(400, 'versionCode must be a non-negative integer');
    }

    if (apiKey) {
      const slugAllowed =
        apiKey.allowed_app_slugs.includes('*') || apiKey.allowed_app_slugs.includes(appSlug);
      if (!slugAllowed) {
        throw new ReleaseUploadError(403, `API key is not scoped for appSlug "${appSlug}"`);
      }
      if (!apiKey.allowed_platforms.includes(platform)) {
        throw new ReleaseUploadError(403, `API key is not scoped for platform "${platform}"`);
      }
    }

    const config = getStoreConfig();
    const appDef = await getAppFromDb(appSlug);
    if (!appDef) {
      throw new ReleaseUploadError(404, `App "${appSlug}" not found in app registry`);
    }
    if (platform === 'ios' && !appDef.ios?.enabled) {
      throw new ReleaseUploadError(400, `iOS distribution is disabled for "${appSlug}"`);
    }
    if (platform === 'android' && !appDef.android?.enabled) {
      throw new ReleaseUploadError(400, `Android distribution is disabled for "${appSlug}"`);
    }

    const safeSlug = sanitizeSegment(appSlug);
    const safeVersion = sanitizeSegment(version);
    let fileName: string;
    let finalPath: string;

    if (platform === 'ios') {
      fileName = `${safeVersion}.ipa`;
      const targetDir = path.join(env.altstoreDir, 'ipa', safeSlug);
      await fsp.mkdir(targetDir, { recursive: true });
      finalPath = path.join(targetDir, fileName);
    } else {
      fileName = `${safeSlug}-${safeVersion}.apk`;
      const targetDir = path.join(env.fdroidDir, 'repo');
      await fsp.mkdir(targetDir, { recursive: true });
      finalPath = path.join(targetDir, fileName);
    }

    await fsp.rename(tempFilePath, finalPath);
    tempFilePath = null;

    const { rows } = await pool.query(
      `INSERT INTO releases (
         app_slug, platform, version, version_code, title, description,
         min_os_version, file_name, file_size, sha256
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       ON CONFLICT (app_slug, platform, version)
       DO UPDATE SET
         version_code = EXCLUDED.version_code,
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         min_os_version = EXCLUDED.min_os_version,
         file_name = EXCLUDED.file_name,
         file_size = EXCLUDED.file_size,
         sha256 = EXCLUDED.sha256,
         created_at = NOW()
       RETURNING id, app_slug, platform, version, version_code, title, file_name, file_size, sha256, created_at`,
      [
        appSlug,
        platform,
        version,
        versionCode,
        title,
        description,
        minOsVersion,
        fileName,
        fileSize,
        sha256,
      ]
    );

    if (platform === 'ios') {
      await rebuildAltstoreIndex();
    } else {
      await syncFdroidMetadata(config);
      enqueueFdroidUpdate().catch((err) => {
        console.error('[releases] Background fdroid update failed:', err);
      });
    }

    return {
      release: rows[0],
      fdroidQueued: platform === 'android',
    };
  } finally {
    if (tempFilePath) {
      await fsp.unlink(tempFilePath).catch(() => {});
    }
  }
}
