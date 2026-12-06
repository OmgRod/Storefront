import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { env } from '../config.js';
import { pool } from '../db/index.js';
import { ReleaseRecord } from '../types.js';

const execFileAsync = promisify(execFile);

function butlerConfigPath(): string {
  return path.join(env.dataDir, 'butler.json');
}

async function readButlerApiKey(): Promise<string | null> {
  try {
    const raw = await fs.readFile(butlerConfigPath(), 'utf8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return parsed.apiKey?.trim() || null;
  } catch {
    return null;
  }
}

export async function getButlerStatus(): Promise<{ configured: boolean }> {
  const key = await readButlerApiKey();
  return { configured: Boolean(key) };
}

export async function setButlerApiKey(apiKey: string): Promise<void> {
  await fs.mkdir(env.dataDir, { recursive: true });
  await fs.writeFile(
    butlerConfigPath(),
    JSON.stringify({ apiKey: apiKey.trim() }, null, 2),
    'utf8'
  );
}

export function defaultItchChannel(platform: string): string {
  switch (platform) {
    case 'windows':
      return 'windows';
    case 'macos':
      return 'osx';
    case 'linux':
      return 'linux';
    case 'android':
      return 'android';
    default:
      return platform;
  }
}

function getLocalReleasePath(rel: ReleaseRecord): string {
  if (rel.platform === 'ios') {
    return path.join(env.altstoreDir, 'ipa', rel.app_slug, rel.file_name);
  }
  if (rel.platform === 'android') {
    return path.join(env.fdroidDir, 'repo', rel.file_name);
  }
  return path.join(env.dataDir, 'releases', rel.platform, rel.app_slug, rel.file_name);
}

export async function pushReleaseToItch(
  releaseId: number,
  targetOverride?: string,
  channelOverride?: string
): Promise<{ output: string; target: string; channel: string }> {
  const apiKey = await readButlerApiKey();
  if (!apiKey) {
    throw new Error('itch.io Butler API key is not configured in Settings');
  }

  const { rows: relRows } = await pool.query<ReleaseRecord>(
    `SELECT id, app_slug, platform, version, file_name, external_url
     FROM releases WHERE id = $1`,
    [releaseId]
  );
  const rel = relRows[0];
  if (!rel) {
    throw new Error('Release not found');
  }

  const { rows: appRows } = await pool.query<{ itch_target: string | null }>(
    'SELECT itch_target FROM apps WHERE slug = $1',
    [rel.app_slug]
  );
  const target = (targetOverride?.trim() || appRows[0]?.itch_target?.trim() || '').toLowerCase();
  if (!target || !target.includes('/')) {
    throw new Error('itch.io target (user/game) is not set for this app');
  }

  const channel = (channelOverride?.trim() || defaultItchChannel(rel.platform)).toLowerCase();
  let filePath = getLocalReleasePath(rel);
  let tempFile: string | null = null;

  try {
    if (rel.external_url) {
      const resp = await fetch(rel.external_url, { redirect: 'follow' });
      if (!resp.ok || !resp.body) {
        throw new Error(`Failed to fetch external URL: HTTP ${resp.status}`);
      }
      tempFile = path.join(env.dataDir, 'tmp', `butler-${crypto.randomUUID()}-${rel.file_name}`);
      await fs.mkdir(path.dirname(tempFile), { recursive: true });
      await fs.writeFile(tempFile, Buffer.from(await resp.arrayBuffer()));
      filePath = tempFile;
    }

    const { stdout, stderr } = await execFileAsync(
      'butler',
      ['push', filePath, `${target}:${channel}`, '--userversion', rel.version],
      {
        env: { ...process.env, BUTLER_API_KEY: apiKey },
        timeout: 10 * 60 * 1000,
      }
    );

    return {
      output: [stdout, stderr].filter(Boolean).join('\n').trim(),
      target,
      channel,
    };
  } finally {
    if (tempFile) {
      await fs.unlink(tempFile).catch(() => {});
    }
  }
}
