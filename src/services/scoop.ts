import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { env, getStoreConfig } from '../config.js';
import { getAppFromDb, listAppsFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { ReleaseRecord } from '../types.js';
import { getLocalReleasePath } from './releasePaths.js';

const execFileAsync = promisify(execFile);

function getDownloadUrl(baseUrl: string, rel: ReleaseRecord): string {
  if (rel.external_url) {
    return rel.external_url;
  }
  return `${baseUrl}/api/public/releases/${rel.id}/download`;
}

export function getScoopRepoDir(): string {
  return path.join(env.dataDir, 'scoop-bucket');
}

async function detectExeInZip(zipUrlOrPath: string): Promise<string | null> {
  try {
    let localPath = zipUrlOrPath;
    let tempFile: string | null = null;
    if (zipUrlOrPath.startsWith('http://') || zipUrlOrPath.startsWith('https://')) {
      const resp = await fetch(zipUrlOrPath, { redirect: 'follow' });
      if (!resp.ok || !resp.body) return null;
      tempFile = path.join(env.dataDir, 'tmp', `scoop-inspect-${Date.now()}.zip`);
      await fs.mkdir(path.dirname(tempFile), { recursive: true });
      const buf = Buffer.from(await resp.arrayBuffer());
      await fs.writeFile(tempFile, buf);
      localPath = tempFile;
    }

    try {
      const { stdout } = await execFileAsync(
        'python3',
        ['-c', 'import zipfile, sys; print("\\n".join(zipfile.ZipFile(sys.argv[1]).namelist()))', localPath],
        { timeout: 10000 }
      );
      const exes = stdout
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => s.toLowerCase().endsWith('.exe') && !s.toLowerCase().includes('unins'));
      if (exes.length === 0) return null;
      // Prefer top-level .exe
      exes.sort((a, b) => a.split('/').length - b.split('/').length);
      return exes[0];
    } finally {
      if (tempFile) {
        await fs.unlink(tempFile).catch(() => {});
      }
    }
  } catch {
    return null;
  }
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
  const downloadUrl = getDownloadUrl(config.baseUrl, latest);
  let exePath = app.windows.bin || null;

  if (!exePath && latest.file_name.toLowerCase().endsWith('.zip')) {
    const localZip = getLocalReleasePath(latest);
    const hasLocal = await fs
      .access(localZip)
      .then(() => true)
      .catch(() => false);
    exePath = await detectExeInZip(hasLocal ? localZip : downloadUrl);
  } else if (!exePath && latest.file_name.toLowerCase().endsWith('.exe')) {
    exePath = path.basename(latest.file_name);
  }

  const manifest: Record<string, unknown> = {
    version: latest.version,
    description: app.subtitle || app.description || latest.description || app.name,
    homepage: config.baseUrl,
    license: app.android?.license || 'Unknown',
    url: downloadUrl,
    hash: latest.sha256,
  };

  if (exePath) {
    manifest.bin = [[exePath, app.slug]];
    manifest.shortcuts = [[exePath, app.name]];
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
    gitUrl: `${config.baseUrl}/scoop.git`,
    apps: entries,
  };
}

let scoopSyncLock: Promise<void> = Promise.resolve();

export async function syncScoopBucket(): Promise<void> {
  const run = async () => {
    const repoDir = getScoopRepoDir();
    const bucketDir = path.join(repoDir, 'bucket');
    await fs.mkdir(bucketDir, { recursive: true });

    const config = getStoreConfig();
    const apps = await listAppsFromDb();
    const expectedFiles = new Set<string>();

    for (const app of apps) {
      if (!app.windows?.enabled) continue;
      const manifest = await buildScoopManifest(app.slug);
      if (!manifest) continue;
      const fileName = `${app.slug}.json`;
      expectedFiles.add(fileName);
      await fs.writeFile(
        path.join(bucketDir, fileName),
        JSON.stringify(manifest, null, 2) + '\n',
        'utf8'
      );
    }

    // Remove stale manifests
    const existing = await fs.readdir(bucketDir);
    for (const f of existing) {
      if (f.endsWith('.json') && !expectedFiles.has(f)) {
        await fs.unlink(path.join(bucketDir, f)).catch(() => {});
      }
    }

    await fs.writeFile(
      path.join(repoDir, 'README.md'),
      `# ${config.storeName} Scoop Bucket\n\n\`\`\`powershell\nscoop bucket add storefront ${config.baseUrl}/scoop.git\n\`\`\`\n`,
      'utf8'
    );

    try {
      const gitDir = path.join(repoDir, '.git');
      let hasGit = false;
      try {
        await fs.access(gitDir);
        hasGit = true;
      } catch {
        hasGit = false;
      }

      if (!hasGit) {
        await execFileAsync('git', ['init', '-b', 'main'], { cwd: repoDir });
        await execFileAsync('git', ['config', 'user.name', 'Storefront'], { cwd: repoDir });
        await execFileAsync('git', ['config', 'user.email', 'storefront@localhost'], { cwd: repoDir });
      }

      await execFileAsync('git', ['add', '-A'], { cwd: repoDir });
      const { stdout: statusOut } = await execFileAsync('git', ['status', '--porcelain'], {
        cwd: repoDir,
      });
      if (statusOut.trim().length > 0) {
        await execFileAsync('git', ['commit', '-m', `Update Scoop bucket (${new Date().toISOString()})`], {
          cwd: repoDir,
        });
      }
      await execFileAsync('git', ['update-server-info'], { cwd: repoDir });
    } catch (err) {
      console.warn('[scoop] git sync skipped/failed:', err instanceof Error ? err.message : err);
    }
  };

  scoopSyncLock = scoopSyncLock.then(run, run);
  return scoopSyncLock;
}
