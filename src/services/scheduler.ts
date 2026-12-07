import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config.js';
import { rebuildAltstoreIndex } from './altstore.js';
import { buildAptRelease } from './apt.js';
import { enqueueFdroidUpdate, syncFdroidMetadata } from './fdroid.js';
import { writeFlatpakMetadataFiles } from './linuxBuilds.js';
import { buildScoopBucketIndex, syncScoopBucket } from './scoop.js';

export interface SchedulerState {
  intervalMinutes: number; // 0 = disabled
  lastRunAt: string | null;
  lastError: string | null;
  running: boolean;
}

const state: SchedulerState = {
  intervalMinutes: 0,
  lastRunAt: null,
  lastError: null,
  running: false,
};

let timer: NodeJS.Timeout | null = null;

function configFilePath(): string {
  return path.join(env.dataDir, 'scheduler.json');
}

export async function refreshAllRepos(): Promise<{ ok: boolean; lastRunAt: string; error?: string }> {
  if (state.running) {
    return { ok: true, lastRunAt: state.lastRunAt ?? new Date().toISOString() };
  }
  state.running = true;
  state.lastError = null;
  try {
    await rebuildAltstoreIndex();
    await syncFdroidMetadata();
    enqueueFdroidUpdate();
    await syncScoopBucket();
    await buildScoopBucketIndex();
    await buildAptRelease();
    await writeFlatpakMetadataFiles();
    state.lastRunAt = new Date().toISOString();
    return { ok: true, lastRunAt: state.lastRunAt };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    state.lastError = msg;
    state.lastRunAt = new Date().toISOString();
    return { ok: false, lastRunAt: state.lastRunAt, error: msg };
  } finally {
    state.running = false;
  }
}

function applyTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  if (state.intervalMinutes > 0) {
    timer = setInterval(() => {
      void refreshAllRepos();
    }, state.intervalMinutes * 60 * 1000);
    timer.unref();
  }
}

export async function initScheduler(): Promise<void> {
  try {
    const raw = await fs.readFile(configFilePath(), 'utf8');
    const parsed = JSON.parse(raw) as { intervalMinutes?: number };
    if (typeof parsed.intervalMinutes === 'number' && parsed.intervalMinutes >= 0) {
      state.intervalMinutes = parsed.intervalMinutes;
    }
  } catch {
    // No saved scheduler config yet
  }
  applyTimer();
}

export async function setSchedulerInterval(intervalMinutes: number): Promise<SchedulerState> {
  state.intervalMinutes = Math.max(0, Math.floor(intervalMinutes));
  await fs.mkdir(env.dataDir, { recursive: true });
  await fs.writeFile(
    configFilePath(),
    JSON.stringify({ intervalMinutes: state.intervalMinutes }, null, 2),
    'utf8'
  );
  applyTimer();
  return getSchedulerState();
}

export function getSchedulerState(): SchedulerState {
  return { ...state };
}
