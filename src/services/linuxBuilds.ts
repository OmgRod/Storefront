import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { env, getStoreConfig } from '../config.js';
import { getAppFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import {
  AppDefinition,
  LinuxBuildRecord,
  LinuxFormat,
  LinuxPayloadRecord,
  LinuxSourceFormat,
  ReleaseRecord,
} from '../types.js';
import {
  buildAppImagePackage,
  buildDebPackage,
  buildFileName,
  buildFlatpakPackage,
  buildZipPackage,
  deriveBuildMetadata,
  detectSourceFormat,
  flatpakInstallScript,
  flatpakRef,
  flatpakRepoFile,
  normalizeLinuxPayload,
  refreshFlatpakRepo,
  resolveIconForBuild,
} from './linuxFormats.js';
import { dataRelativePath, findTool, sha256File } from './linuxTools.js';

export const LINUX_FORMATS: LinuxFormat[] = ['zip', 'deb', 'appimage', 'flatpak'];

const RELEASE_COLUMNS = `id, app_slug, platform, version, version_code, title, description,
  min_os_version, file_name, file_size, sha256, external_url, source_format, converted_at, created_at`;

let flatpakRepoLock: Promise<unknown> = Promise.resolve();

function withFlatpakRepoLock<T>(task: () => Promise<T>): Promise<T> {
  const result = flatpakRepoLock.then(task, task);
  flatpakRepoLock = result.catch(() => undefined);
  return result;
}

export function linuxPaths() {
  const payloadRoot = path.join(env.linuxDir, 'payloads');
  const workRoot = path.join(env.linuxDir, 'work');
  const sourceRoot = path.join(env.linuxDir, 'source');
  const buildRoot = path.join(env.dataDir, 'public', 'linux-builds');
  const flatpakRepo = path.join(env.flatpakDir, 'repo');
  return { payloadRoot, workRoot, sourceRoot, buildRoot, flatpakRepo };
}

export async function ensureLinuxDirs(): Promise<void> {
  const dirs = linuxPaths();
  await Promise.all(
    [
      dirs.payloadRoot,
      dirs.workRoot,
      dirs.sourceRoot,
      dirs.buildRoot,
      dirs.flatpakRepo,
      path.join(env.dataDir, 'tmp'),
    ].map((dir) => fsp.mkdir(dir, { recursive: true }))
  );
}

function safeSegment(value: string): string {
  return path.basename(value).replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function getRelease(releaseId: number): Promise<ReleaseRecord | null> {
  const { rows } = await pool.query<ReleaseRecord>(
    `SELECT ${RELEASE_COLUMNS} FROM releases WHERE id = $1`,
    [releaseId]
  );
  return rows[0] ?? null;
}

export async function getLinuxRelease(releaseId: number): Promise<ReleaseRecord | null> {
  const release = await getRelease(releaseId);
  return release && release.platform === 'linux' ? release : null;
}

export async function getBuildsForRelease(releaseId: number): Promise<LinuxBuildRecord[]> {
  const { rows } = await pool.query<LinuxBuildRecord>(
    `SELECT id, release_id, app_slug, version, format, file_name, file_size, sha256,
            storage_path, external_url, is_primary, status, error, arch, created_at, updated_at
     FROM linux_builds WHERE release_id = $1 ORDER BY format`,
    [releaseId]
  );
  return rows;
}

export async function getBuildById(buildId: number): Promise<LinuxBuildRecord | null> {
  const { rows } = await pool.query<LinuxBuildRecord>(
    `SELECT id, release_id, app_slug, version, format, file_name, file_size, sha256,
            storage_path, external_url, is_primary, status, error, arch, created_at, updated_at
     FROM linux_builds WHERE id = $1`,
    [buildId]
  );
  return rows[0] ?? null;
}

export async function getBuildsForApp(appSlug: string): Promise<LinuxBuildRecord[]> {
  const { rows } = await pool.query<LinuxBuildRecord>(
    `SELECT id, release_id, app_slug, version, format, file_name, file_size, sha256,
            storage_path, external_url, is_primary, status, error, arch, created_at, updated_at
     FROM linux_builds
     WHERE app_slug = $1 AND status = 'ready'
     ORDER BY created_at DESC, format`,
    [appSlug]
  );
  return rows;
}

export async function getLatestBuildsByApp(): Promise<Map<string, LinuxBuildRecord>> {
  const { rows } = await pool.query<LinuxBuildRecord>(
    `SELECT DISTINCT ON (app_slug, format)
            id, release_id, app_slug, version, format, file_name, file_size, sha256,
            storage_path, external_url, is_primary, status, error, arch, created_at, updated_at
     FROM linux_builds
     WHERE status = 'ready'
     ORDER BY app_slug, format, created_at DESC`
  );
  const result = new Map<string, LinuxBuildRecord>();
  for (const build of rows) result.set(`${build.app_slug}:${build.format}`, build);
  return result;
}

async function getPayload(releaseId: number): Promise<LinuxPayloadRecord | null> {
  const { rows } = await pool.query<LinuxPayloadRecord>(
    `SELECT release_id, source_format, payload_path, source_path, executable, icon_path,
            desktop_path, arch, metadata, error, created_at, updated_at
     FROM linux_payloads WHERE release_id = $1`,
    [releaseId]
  );
  return rows[0] ?? null;
}

async function upsertPayload(record: {
  releaseId: number;
  sourceFormat: LinuxSourceFormat;
  payloadPath: string;
  sourcePath: string | null;
  executable: string | null;
  iconPath: string | null;
  desktopPath: string | null;
  arch: string;
  metadata: Record<string, unknown>;
  error?: string | null;
}): Promise<void> {
  await pool.query(
    `INSERT INTO linux_payloads (
       release_id, source_format, payload_path, source_path, executable, icon_path,
       desktop_path, arch, metadata, error
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
     ON CONFLICT (release_id) DO UPDATE SET
       source_format = EXCLUDED.source_format,
       payload_path = EXCLUDED.payload_path,
       source_path = EXCLUDED.source_path,
       executable = EXCLUDED.executable,
       icon_path = EXCLUDED.icon_path,
       desktop_path = EXCLUDED.desktop_path,
       arch = EXCLUDED.arch,
       metadata = EXCLUDED.metadata,
       error = EXCLUDED.error,
       updated_at = NOW()`,
    [
      record.releaseId,
      record.sourceFormat,
      record.payloadPath,
      record.sourcePath,
      record.executable,
      record.iconPath,
      record.desktopPath,
      record.arch,
      JSON.stringify(record.metadata),
      record.error ?? null,
    ]
  );
}

async function upsertBuild(record: {
  release: ReleaseRecord;
  format: LinuxFormat;
  fileName: string;
  fileSize: number | string;
  sha256: string;
  storagePath: string | null;
  externalUrl: string | null;
  isPrimary: boolean;
  status: 'ready' | 'failed';
  error?: string | null;
  arch?: string | null;
}): Promise<LinuxBuildRecord> {
  const { rows } = await pool.query<LinuxBuildRecord>(
    `INSERT INTO linux_builds (
       release_id, app_slug, version, format, file_name, file_size, sha256,
       storage_path, external_url, is_primary, status, error, arch
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     ON CONFLICT (release_id, format) DO UPDATE SET
       file_name = EXCLUDED.file_name,
       file_size = EXCLUDED.file_size,
       sha256 = EXCLUDED.sha256,
       storage_path = EXCLUDED.storage_path,
       external_url = EXCLUDED.external_url,
       is_primary = EXCLUDED.is_primary,
       status = EXCLUDED.status,
       error = EXCLUDED.error,
       arch = EXCLUDED.arch,
       updated_at = NOW()
     RETURNING id, release_id, app_slug, version, format, file_name, file_size, sha256,
               storage_path, external_url, is_primary, status, error, arch, created_at, updated_at`,
    [
      record.release.id,
      record.release.app_slug,
      record.release.version,
      record.format,
      record.fileName,
      String(record.fileSize),
      record.sha256,
      record.storagePath,
      record.externalUrl,
      record.isPrimary,
      record.status,
      record.error ?? null,
      record.arch ?? null,
    ]
  );
  return rows[0];
}

async function downloadExternalArtifact(url: string, target: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(url, { redirect: 'follow' });
  } catch (err) {
    throw new Error(`Failed to download external artifact: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!response.ok || !response.body) {
    throw new Error(`External artifact returned HTTP ${response.status} ${response.statusText}`);
  }
  await fsp.mkdir(path.dirname(target), { recursive: true });
  const stream = Readable.fromWeb(response.body as import('node:stream/web').ReadableStream);
  await pipeline(stream, fs.createWriteStream(target));
}

export async function resolveSourceArtifact(
  release: ReleaseRecord
): Promise<{ path: string; originalName: string; external: boolean }> {
  const paths = linuxPaths();
  const slug = safeSegment(release.app_slug);
  const version = safeSegment(release.version);
  const candidates = [
    path.join(paths.sourceRoot, slug, version, safeSegment(release.file_name)),
    path.join(env.dataDir, 'packages', 'linux', slug, safeSegment(release.file_name)),
    path.join(env.dataDir, 'releases', 'linux', slug, safeSegment(release.file_name)),
  ];

  for (const candidate of candidates) {
    if (await fsp.stat(candidate).then((s) => s.isFile()).catch(() => false)) {
      return { path: candidate, originalName: release.file_name, external: false };
    }
  }

  if (release.external_url && /^https?:\/\//i.test(release.external_url)) {
    const target = candidates[0];
    await downloadExternalArtifact(release.external_url, target);
    return { path: target, originalName: release.file_name, external: true };
  }

  throw new Error(`Linux artifact for release ${release.id} is not available on disk`);
}

interface OutputContext {
  release: ReleaseRecord;
  app: AppDefinition;
  payloadDir: string;
  executable: string | null;
  icon: string | null;
  sourceFormat: LinuxSourceFormat;
  sourceFile: { path: string; originalName: string; external: boolean };
  force: boolean;
}

export async function buildOutputs(
  context: OutputContext,
  buildRecords?: LinuxBuildRecord[],
): Promise<LinuxBuildRecord[]> {
  const config = getStoreConfig();
  const paths = linuxPaths();
  const meta = deriveBuildMetadata(context.app, context.release, config.baseUrl, context.executable);
  const payloadForBuild = {
    dir: context.payloadDir,
    executable: context.executable,
    executableCommand: meta.command,
    icon: context.icon,
    desktop: null,
    arch: meta.debArch,
    sourceFormat: context.sourceFormat,
    sourceMetadata: {},
    files: [],
  };
  const icon = await resolveIconForBuild(payloadForBuild, meta, path.join(paths.workRoot, 'icons'));

  // Determine which formats to build
  const selectedFormats = new Set<LinuxFormat>(LINUX_FORMATS);
  
  const results: LinuxBuildRecord[] = [];
  let flatpakSucceeded = false;

  for (const format of LINUX_FORMATS) {
    if (!selectedFormats.has(format)) continue;

    const fileName = buildFileName(format, meta);
    const outputFile = path.join(paths.buildRoot, safeSegment(context.release.app_slug), safeSegment(context.release.version), format, fileName);

    if (format === context.sourceFormat && !context.force) {
      const size = Number(context.release.file_size) || 0;
      results.push(
        await upsertBuild({
          release: context.release,
          format,
          fileName: context.release.file_name,
          fileSize: size,
          sha256: context.release.sha256,
          storagePath: context.sourceFile.external ? null : dataRelativePath(env.dataDir, context.sourceFile.path),
          externalUrl: context.release.external_url,
          isPrimary: true,
          status: 'ready',
          arch: meta.debArch,
        })
      );
      if (format === 'flatpak') flatpakSucceeded = true;
      continue;
    }

    try {
      await fsp.mkdir(path.dirname(outputFile), { recursive: true });
      const workDir = path.join(paths.workRoot, safeSegment(context.release.app_slug), safeSegment(context.release.version), format);
      await fsp.rm(workDir, { recursive: true, force: true });
      await fsp.mkdir(workDir, { recursive: true });

      if (format === 'zip') {
        await buildZipPackage(payloadForBuild, outputFile);
      } else if (format === 'deb') {
        await buildDebPackage(payloadForBuild, meta, icon, outputFile);
      } else if (format === 'appimage') {
        await buildAppImagePackage(payloadForBuild, meta, icon, outputFile);
      } else {
        await buildFlatpakPackage(payloadForBuild, meta, icon, outputFile, paths.flatpakRepo);
      }

      const { sha256, size } = await sha256File(outputFile);
      results.push(
        await upsertBuild({
          release: context.release,
          format,
          fileName,
          fileSize: size,
          sha256,
          storagePath: dataRelativePath(env.dataDir, outputFile),
          externalUrl: null,
          isPrimary: false,
          status: 'ready',
          arch: meta.debArch,
        })
      );
      if (format === 'flatpak') flatpakSucceeded = true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[linux-builds] ${format} build failed for ${context.release.app_slug}@${context.release.version}:`, message);
      results.push(
        await upsertBuild({
          release: context.release,
          format,
          fileName,
          fileSize: 0,
          sha256: '',
          storagePath: null,
          externalUrl: null,
          isPrimary: false,
          status: 'failed',
          error: message,
          arch: meta.debArch,
        })
      );
    }
  }

  await pool.query('UPDATE releases SET source_format = $1, converted_at = NOW() WHERE id = $2', [
    context.sourceFormat,
    context.release.id,
  ]);

  if (flatpakSucceeded) {
    await withFlatpakRepoLock(async () => {
      try {
        await refreshFlatpakRepo(paths.flatpakRepo);
      } catch (err) {
        console.error('[linux-builds] Flatpak repo refresh failed:', err);
      }
    });
  }

  return results;
}

/** Normalize an uploaded artifact and generate every other Linux format. */
export async function processLinuxRelease(
  releaseId: number,
  options: { force?: boolean; sourceFormat?: LinuxSourceFormat } = {}
): Promise<LinuxBuildRecord[]> {
  await ensureLinuxDirs();
  const release = await getLinuxRelease(releaseId);
  if (!release) throw new Error(`Linux release ${releaseId} not found`);
  const app = await getAppFromDb(release.app_slug);
  if (!app) throw new Error(`App "${release.app_slug}" not found`);
  if (!app.linux?.enabled) throw new Error(`Linux distribution is disabled for "${app.slug}"`);

  const paths = linuxPaths();
  const sourceFile = await resolveSourceArtifact(release);
  const sourceFormat = options.sourceFormat ?? (await detectSourceFormat(sourceFile.path, sourceFile.originalName));
  const workDir = path.join(paths.workRoot, 'normalize', safeSegment(release.app_slug), safeSegment(release.version));

  try {
    const payload = await normalizeLinuxPayload(sourceFile.path, sourceFile.originalName, workDir, {
      executableHint: app.linux?.executable,
      slug: app.slug,
    });

    await upsertPayload({
      releaseId: release.id,
      sourceFormat: payload.sourceFormat,
      payloadPath: dataRelativePath(env.dataDir, payload.dir),
      sourcePath: sourceFile.external
        ? null
        : dataRelativePath(env.dataDir, sourceFile.path),
      executable: payload.executable,
      iconPath: payload.icon,
      desktopPath: payload.desktop,
      arch: payload.arch,
      metadata: {
        ...payload.sourceMetadata,
        detectedArch: payload.arch,
        detectedExecutable: payload.executable,
        detectedFiles: payload.files,
      },
    });

    const existingBuilds = await getBuildsForRelease(release.id);
    return await buildOutputs({
      release,
      app,
      payloadDir: payload.dir,
      executable: payload.executable,
      icon: payload.icon,
      sourceFormat: payload.sourceFormat,
      sourceFile,
      force: options.force ?? false,
    }, existingBuilds);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await upsertPayload({
      releaseId: release.id,
      sourceFormat: sourceFormat,
      payloadPath: '',
      sourcePath: null,
      executable: null,
      iconPath: null,
      desktopPath: null,
      arch: app.linux?.arch ?? 'amd64',
      metadata: {},
      error: message,
    });
    throw err;
  }
}

/** Regenerate outputs from a stored payload (used after metadata edits). */
export async function rebuildLinuxBuilds(releaseId: number): Promise<LinuxBuildRecord[]> {
  await ensureLinuxDirs();
  const release = await getLinuxRelease(releaseId);
  if (!release) throw new Error(`Linux release ${releaseId} not found`);
  const app = await getAppFromDb(release.app_slug);
  if (!app) throw new Error(`App "${release.app_slug}" not found`);

  const payloadRecord = await getPayload(releaseId);
  if (!payloadRecord || !payloadRecord.payload_path) {
    return processLinuxRelease(releaseId, { force: true });
  }

  const payloadDir = path.resolve(env.dataDir, payloadRecord.payload_path);
  if (!(await fsp.stat(payloadDir).then((s) => s.isDirectory()).catch(() => false))) {
    return processLinuxRelease(releaseId, { force: true });
  }

  const sourceFile = await fsp
    .stat(payloadRecord.source_path ? path.resolve(env.dataDir, payloadRecord.source_path) : '')
    .then((stat) =>
      stat.isFile()
        ? {
            path: path.resolve(env.dataDir, payloadRecord.source_path as string),
            originalName: release.file_name,
            external: false,
          }
        : null
    )
    .catch(() => null);

  const existingBuilds = await getBuildsForRelease(releaseId);
  const primaryFormat = (existingBuilds.find((b) => b.is_primary)?.format ??
    payloadRecord.source_format) as LinuxSourceFormat;

  return buildOutputs({
    release,
    app,
    payloadDir,
    executable: payloadRecord.executable,
    icon: payloadRecord.icon_path,
    sourceFormat: sourceFile
      ? await detectSourceFormat(sourceFile.path, sourceFile.originalName)
      : primaryFormat,
    sourceFile: sourceFile ?? {
      path: '',
      originalName: release.file_name,
      external: Boolean(release.external_url),
    },
    force: true,
  }, existingBuilds);
}

export async function rebuildAllLinuxBuilds(): Promise<{ processed: number; failed: number }> {
  const { rows } = await pool.query<{ id: number }>(
    `SELECT id FROM releases WHERE platform = 'linux' ORDER BY created_at DESC`
  );
  let processed = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      await rebuildLinuxBuilds(row.id);
      processed += 1;
    } catch (err) {
      failed += 1;
      console.error(`[linux-builds] Rebuild failed for release ${row.id}:`, err);
    }
  }
  return { processed, failed };
}

export function resolveBuildPath(build: LinuxBuildRecord): string | null {
  if (!build.storage_path) return null;
  const resolved = path.resolve(env.dataDir, build.storage_path);
  const root = path.resolve(env.dataDir);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) return null;
  return resolved;
}

export async function linuxToolStatus(): Promise<Record<string, boolean>> {
  const tools = await Promise.all(
    ['dpkg-deb', 'flatpak', 'ostree', 'mksquashfs', 'unzip', 'zip', 'patchelf'].map(async (tool) => [
      tool,
      Boolean(await findTool(tool)),
    ])
  );
  const appimagetool = await findTool(
    process.env.APPIMAGETOOL_PATH ?? '',
    '/opt/appimagetool/AppRun',
    '/usr/local/bin/appimagetool',
    'appimagetool'
  );
  return {
    ...Object.fromEntries(tools),
    appimagetool: Boolean(appimagetool),
  };
}

export async function writeFlatpakMetadataFiles(): Promise<void> {
  await ensureLinuxDirs();
  const config = getStoreConfig();
  const apps = await pool.query<{ slug: string }>(
    `SELECT DISTINCT app_slug AS slug FROM linux_builds WHERE format = 'flatpak' AND status = 'ready'`
  );
  for (const row of apps.rows) {
    const app = await getAppFromDb(row.slug);
    if (!app?.linux?.enabled) continue;
    const builds = await getBuildsForApp(row.slug);
    const build = builds.find((b) => b.format === 'flatpak');
    if (!build) continue;
    const meta = deriveBuildMetadata(app, {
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
    } as ReleaseRecord, config.baseUrl);
    const refPath = path.join(env.flatpakDir, `${safeSegment(app.slug)}.flatpakref`);
    const scriptPath = path.join(env.flatpakDir, 'install', `${safeSegment(app.slug)}.sh`);
    await fsp.mkdir(path.dirname(scriptPath), { recursive: true });
    await fsp.writeFile(refPath, flatpakRef(meta, config.baseUrl, config.storeName), 'utf8');
    await fsp.writeFile(scriptPath, flatpakInstallScript(meta, config.baseUrl, config.storeName), 'utf8');
    await fsp.chmod(scriptPath, 0o755);
  }
  const repoFile = path.join(env.flatpakDir, 'store.flatpakrepo');
  await fsp.writeFile(repoFile, flatpakRepoFile(config.storeName, `${config.baseUrl}/flatpak/repo/`), 'utf8');
}
