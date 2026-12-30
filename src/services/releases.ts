import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { FastifyRequest } from 'fastify';
import { env, getStoreConfig } from '../config.js';
import { getAppFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { ApiKeyRecord, LinuxFormat, LinuxSourceFormat, Platform } from '../types.js';
import { rebuildAltstoreIndex } from './altstore.js';
import { syncScoopBucket } from './scoop.js';
import { pushReleaseToItch } from './butler.js';
import { enqueueFdroidUpdate, syncFdroidMetadata } from './fdroid.js';
import { processLinuxRelease } from './linuxBuilds.js';
import { detectSourceFormat } from './linuxFormats.js';

const VALID_PLATFORMS: Platform[] = ['ios', 'android', 'windows', 'macos', 'linux'];
const VALID_LINUX_FORMATS: LinuxFormat[] = ['zip', 'deb', 'appimage', 'flatpak'];

function sanitizeSegment(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, '_');
}

function defaultExtensionForPlatform(platform: Platform): string {
  switch (platform) {
    case 'ios':
      return '.ipa';
    case 'android':
      return '.apk';
    case 'windows':
      return '.zip';
    case 'macos':
      return '.dmg';
    case 'linux':
      return '.deb';
  }
}

function extensionForLinuxFormat(format: LinuxSourceFormat): string {
  switch (format) {
    case 'zip':
      return '.zip';
    case 'deb':
      return '.deb';
    case 'appimage':
      return '.AppImage';
    case 'flatpak':
      return '.flatpak';
    case 'tar':
      return '.tar.gz';
    default:
      return '';
  }
}

function inferLinuxFormatFromName(name: string): LinuxSourceFormat {
  const lower = name.toLowerCase();
  if (lower.endsWith('.appimage')) return 'appimage';
  if (lower.endsWith('.flatpak')) return 'flatpak';
  if (lower.endsWith('.deb')) return 'deb';
  if (lower.endsWith('.zip')) return 'zip';
  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz') || lower.endsWith('.tar')) return 'tar';
  return 'unknown';
}

export class ReleaseUploadError extends Error {
  constructor(public statusCode: number, message: string) {
    super(message);
  }
}

async function fetchExternalFileMetadata(
  externalUrl: string,
  saveToPath?: string
): Promise<{ sha256: string; fileSize: number }> {
  let response: Response;
  try {
    response = await fetch(externalUrl, { redirect: 'follow' });
  } catch (err) {
    throw new ReleaseUploadError(
      400,
      `Failed to fetch external URL: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  if (!response.ok || !response.body) {
    throw new ReleaseUploadError(
      400,
      `External URL returned HTTP ${response.status} ${response.statusText}`
    );
  }

  const hash = crypto.createHash('sha256');
  let fileSize = 0;

  const nodeStream = Readable.fromWeb(response.body as import('node:stream/web').ReadableStream);

  if (saveToPath) {
    await fsp.mkdir(path.dirname(saveToPath), { recursive: true });
    const writeStream = fs.createWriteStream(saveToPath);
    nodeStream.on('data', (chunk: Buffer) => {
      hash.update(chunk);
      fileSize += chunk.length;
    });
    await pipeline(nodeStream, writeStream);
  } else {
    for await (const chunk of nodeStream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      hash.update(buf);
      fileSize += buf.length;
    }
  }

  return { sha256: hash.digest('hex'), fileSize };
}

export async function processReleaseUpload(
  request: FastifyRequest,
  apiKey?: ApiKeyRecord
) {
  const fields: Record<string, string> = {};
  let tempFilePath: string | null = null;
  let uploadedFileName = '';
  let sha256 = '';
  let fileSize = 0;

  const tmpDir = path.join(env.dataDir, 'tmp');
  await fsp.mkdir(tmpDir, { recursive: true });

  try {
    if (request.isMultipart()) {
      const parts = request.parts();
      for await (const part of parts) {
        if (part.type === 'file') {
          if (tempFilePath) {
            part.file.resume();
            continue;
          }
          uploadedFileName = part.filename || '';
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
    } else if (request.body && typeof request.body === 'object') {
      const body = request.body as Record<string, unknown>;
      for (const [k, v] of Object.entries(body)) {
        if (v !== undefined && v !== null) {
          fields[k] = String(v).trim();
        }
      }
    }

    const appSlug = fields.appSlug;
    const platform = fields.platform as Platform;
    const version = fields.version;
    const title = fields.title || `${appSlug} ${version}`;
    const description = fields.description || '';
    const minOsVersion = fields.minOsVersion || null;
    const versionCode = fields.versionCode ? Number(fields.versionCode) : null;
    const externalUrl = fields.externalUrl || null;

    if (!tempFilePath && !externalUrl) {
      throw new ReleaseUploadError(400, 'Missing required file field or externalUrl');
    }

    if (externalUrl) {
      let parsed: URL;
      try {
        parsed = new URL(externalUrl);
      } catch {
        throw new ReleaseUploadError(400, 'externalUrl must be a valid URL');
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new ReleaseUploadError(400, 'externalUrl must use http or https');
      }
    }

    if (!appSlug || !platform || !version) {
      throw new ReleaseUploadError(400, 'Missing required fields: appSlug, platform, version');
    }
    if (!VALID_PLATFORMS.includes(platform)) {
      throw new ReleaseUploadError(
        400,
        `platform must be one of: ${VALID_PLATFORMS.join(', ')}`
      );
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
    if (!appDef[platform]?.enabled) {
      throw new ReleaseUploadError(400, `${platform} distribution is disabled for "${appSlug}"`);
    }

    const safeSlug = sanitizeSegment(appSlug);
    const safeVersion = sanitizeSegment(version);
    let fileName: string;
    let finalPath: string | null = null;
    let linuxSourceFormat: LinuxSourceFormat | null = null;

    if (platform === 'ios') {
      fileName = `${safeVersion}.ipa`;
      if (tempFilePath) {
        const targetDir = path.join(env.altstoreDir, 'ipa', safeSlug);
        await fsp.mkdir(targetDir, { recursive: true });
        finalPath = path.join(targetDir, fileName);
      }
    } else if (platform === 'android') {
      fileName = `${safeSlug}-${safeVersion}.apk`;
      const targetDir = path.join(env.fdroidDir, 'repo');
      await fsp.mkdir(targetDir, { recursive: true });
      finalPath = path.join(targetDir, fileName);
    } else {
      const originalExt =
        (uploadedFileName ? path.extname(uploadedFileName) : '') ||
        (externalUrl ? path.extname(new URL(externalUrl).pathname) : '');

      if (platform === 'linux') {
        const requestedFormat = fields.linuxFormat?.toLowerCase();
        if (
          requestedFormat &&
          !VALID_LINUX_FORMATS.includes(requestedFormat as LinuxFormat) &&
          requestedFormat !== 'tar'
        ) {
          throw new ReleaseUploadError(
            400,
            `linuxFormat must be one of: ${[...VALID_LINUX_FORMATS, 'tar', 'auto'].join(', ')}`
          );
        }
        const requested =
          requestedFormat && requestedFormat !== 'auto'
            ? (requestedFormat as LinuxSourceFormat)
            : null;
        linuxSourceFormat =
          requested ??
          (tempFilePath
            ? await detectSourceFormat(tempFilePath, uploadedFileName || originalExt)
            : inferLinuxFormatFromName(originalExt));
        const detectedExt = extensionForLinuxFormat(linuxSourceFormat);
        const ext = detectedExt || sanitizeSegment(originalExt) || defaultExtensionForPlatform(platform);
        fileName = `${safeSlug}-${safeVersion}${ext}`;
      } else {
        const ext = originalExt || defaultExtensionForPlatform(platform);
        fileName = `${safeSlug}-${safeVersion}${sanitizeSegment(ext)}`;
      }

      if (tempFilePath) {
        const targetDir = path.join(env.dataDir, 'packages', platform, safeSlug);
        await fsp.mkdir(targetDir, { recursive: true });
        finalPath = path.join(targetDir, fileName);
      }
    }

    if (tempFilePath && finalPath) {
      await fsp.rename(tempFilePath, finalPath);
      tempFilePath = null;
    } else if (externalUrl) {
      if (platform === 'android' && finalPath) {
        // Download APK into fdroid/repo so fdroidserver can scan & sign the index,
        // while /fdroid/repo/:fileName redirects clients to externalUrl.
        const meta = await fetchExternalFileMetadata(externalUrl, finalPath);
        sha256 = meta.sha256;
        fileSize = meta.fileSize;
      } else if (fields.sha256 && fields.fileSize) {
        sha256 = fields.sha256;
        fileSize = Number(fields.fileSize);
      } else {
        const meta = await fetchExternalFileMetadata(externalUrl);
        sha256 = meta.sha256;
        fileSize = meta.fileSize;
      }
    }

    const { rows } = await pool.query(
      `INSERT INTO releases (
         app_slug, platform, version, version_code, title, description,
         min_os_version, file_name, file_size, sha256, external_url, source_format
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       ON CONFLICT (app_slug, platform, version)
       DO UPDATE SET
         version_code = EXCLUDED.version_code,
         title = EXCLUDED.title,
         description = EXCLUDED.description,
         min_os_version = EXCLUDED.min_os_version,
         file_name = EXCLUDED.file_name,
         file_size = EXCLUDED.file_size,
         sha256 = EXCLUDED.sha256,
         external_url = EXCLUDED.external_url,
         source_format = EXCLUDED.source_format,
         created_at = NOW()
       RETURNING id, app_slug, platform, version, version_code, title, file_name, file_size, sha256, external_url, source_format, created_at`,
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
        externalUrl,
        platform === 'linux' ? linuxSourceFormat : null,
      ]
    );

    if (platform === 'ios') {
      await rebuildAltstoreIndex();
    } else if (platform === 'windows') {
      await syncScoopBucket();
    } else if (platform === 'android') {
      await syncFdroidMetadata(config);
      enqueueFdroidUpdate().catch((err) => {
        console.error('[releases] Background fdroid update failed:', err);
      });
    }

    let linuxConversion: { builds?: Awaited<ReturnType<typeof processLinuxRelease>>; error?: string } | null =
      null;
    if (platform === 'linux' && fields.convertLinux !== 'false') {
      try {
        const builds = await processLinuxRelease(rows[0].id, {
          sourceFormat: linuxSourceFormat ?? undefined,
        });
        linuxConversion = { builds };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('[releases] Linux conversion failed:', message);
        linuxConversion = { error: message };
      }
    }

    const pushToItchVal = fields.pushToItch === 'true' || fields.push_to_itch === 'true';
    let itchResult: { target: string; channel: string; output: string } | null = null;
    if (pushToItchVal) {
      try {
        itchResult = await pushReleaseToItch(
          rows[0].id,
          fields.itchTarget || fields.itch_target,
          fields.itchChannel || fields.itch_channel
        );
      } catch (err) {
        console.error('[releases] Butler push to itch failed:', err);
      }
    }

    return {
      release: rows[0],
      fdroidQueued: platform === 'android',
      linuxConversion,
      itchPushed: Boolean(itchResult),
      itchResult,
    };
  } finally {
    if (tempFilePath) {
      await fsp.unlink(tempFilePath).catch(() => {});
    }
  }
}
