import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config.js';
import { ReleaseRecord } from '../types.js';

function safeSegment(value: string): string {
  return path.basename(value).replace(/[^a-zA-Z0-9._-]/g, '_');
}

/**
 * Resolve where an uploaded artifact lives on disk. Releases created before
 * the Linux conversion feature were written to `packages`, while older code
 * sometimes looked in `releases`; both are supported so existing uploads keep
 * working.
 */
export function getLocalReleasePath(rel: ReleaseRecord): string {
  const slug = safeSegment(rel.app_slug);
  const fileName = safeSegment(rel.file_name);
  if (rel.platform === 'ios') {
    return path.join(env.altstoreDir, 'ipa', slug, fileName);
  }
  if (rel.platform === 'android') {
    return path.join(env.fdroidDir, 'repo', fileName);
  }

  const candidates = [
    path.join(env.dataDir, 'packages', rel.platform, slug, fileName),
    path.join(env.dataDir, 'releases', rel.platform, slug, fileName),
  ];
  if (rel.platform === 'linux') {
    candidates.push(
      path.join(env.linuxDir, 'source', slug, safeSegment(rel.version), fileName)
    );
  }
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? candidates[0];
}
