import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface CommandResult {
  stdout: string;
  stderr: string;
}

/** Run an external tool without a shell so arguments can never be injected. */
export async function runTool(
  command: string,
  args: string[],
  options: { cwd?: string; timeoutMs?: number; env?: NodeJS.ProcessEnv } = {}
): Promise<CommandResult> {
  const { stdout, stderr } = await execFileAsync(command, args, {
    cwd: options.cwd,
    timeout: options.timeoutMs ?? 10 * 60 * 1000,
    maxBuffer: 16 * 1024 * 1024,
    env: options.env ? { ...process.env, ...options.env } : process.env,
  });
  return { stdout: String(stdout), stderr: String(stderr) };
}

/** Resolve the first available executable from a list of candidates. */
export async function findTool(...candidates: string[]): Promise<string | null> {
  const seen = new Set<string>();
  for (const candidate of candidates) {
    if (!candidate || seen.has(candidate)) continue;
    seen.add(candidate);
    if (path.isAbsolute(candidate)) {
      try {
        await fsp.access(candidate, fs.constants.X_OK);
        return candidate;
      } catch {
        continue;
      }
    }
    const pathEnv = process.env.PATH ?? '';
    for (const dir of pathEnv.split(path.delimiter).filter(Boolean)) {
      const full = path.join(dir, candidate);
      try {
        await fsp.access(full, fs.constants.X_OK);
        return full;
      } catch {
        // Try the next PATH entry.
      }
    }
  }
  return null;
}

export function appimagetoolCandidates(): string[] {
  return [
    process.env.APPIMAGETOOL_PATH ?? '',
    '/opt/appimagetool/AppRun',
    '/usr/local/bin/appimagetool',
    'appimagetool',
  ].filter(Boolean);
}

export async function getAppimagetool(): Promise<string> {
  const tool = await findTool(...appimagetoolCandidates());
  if (!tool) {
    throw new Error(
      'appimagetool is not installed. Build the Docker image so it is downloaded, ' +
        'or set APPIMAGETOOL_PATH to an appimagetool executable.'
    );
  }
  return tool;
}

export async function requireTool(name: string, ...alternatives: string[]): Promise<string> {
  const tool = await findTool(name, ...alternatives);
  if (!tool) {
    throw new Error(`Required Linux build tool "${name}" is not installed`);
  }
  return tool;
}

/** Reject archive members that could escape the extraction directory. */
export function assertSafeArchiveEntries(entries: string[]): void {
  for (const raw of entries) {
    const entry = raw.replace(/\\/g, '/');
    if (!entry || entry.startsWith('/') || /^[a-zA-Z]:/.test(entry)) {
      throw new Error(`Unsafe archive path: ${raw}`);
    }
    const parts = entry.split('/');
    if (parts.includes('..')) {
      throw new Error(`Unsafe archive path: ${raw}`);
    }
  }
}

/** Keep every path we persist inside dataDir, even if it came from a upload. */
export function dataRelativePath(dataDir: string, target: string): string {
  const root = path.resolve(dataDir);
  const resolved = path.resolve(target);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error('Refusing to use a path outside the data directory');
  }
  return path.relative(root, resolved);
}

export async function extractZip(file: string, dest: string): Promise<void> {
  await fsp.mkdir(dest, { recursive: true });
  const unzip = await findTool('unzip');
  if (unzip) {
    const listing = await runTool(unzip, ['-Z1', file]);
    assertSafeArchiveEntries(
      listing.stdout
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)
    );
    await runTool(unzip, ['-qq', '-o', file, '-d', dest]);
    return;
  }

  // Development fallback: Node has no zip implementation, but python3 is
  // available in the F-Droid image and zipfile.extractall sanitizes paths.
  await runTool('python3', [
    '-c',
    'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])',
    file,
    dest,
  ]);
}

export async function createZip(sourceDir: string, outputFile: string): Promise<void> {
  await fsp.mkdir(path.dirname(outputFile), { recursive: true });
  const zip = await findTool('zip');
  if (zip) {
    const entries = await fsp.readdir(sourceDir);
    await runTool(zip, ['-q', '-r', outputFile, ...entries], { cwd: sourceDir });
    return;
  }

  await runTool('python3', [
    '-c',
    [
      'import os, sys, zipfile',
      'root, out = sys.argv[1], sys.argv[2]',
      'with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:',
      '    for base, dirs, files in os.walk(root):',
      '        for name in files:',
      '            full = os.path.join(base, name)',
      '            zf.write(full, os.path.relpath(full, root))',
    ].join('\n'),
    sourceDir,
    outputFile,
  ]);
}

export async function extractTar(file: string, dest: string): Promise<void> {
  await fsp.mkdir(dest, { recursive: true });
  const listing = await runTool('tar', ['-tf', file]);
  assertSafeArchiveEntries(
    listing.stdout
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  );
  await runTool('tar', ['-xf', file, '-C', dest]);
}

export async function extractDeb(file: string, dest: string): Promise<{ control: string }> {
  await fsp.mkdir(dest, { recursive: true });
  const dpkgDeb = await requireTool('dpkg-deb');
  await runTool(dpkgDeb, ['-x', file, dest]);
  const control = (await runTool(dpkgDeb, ['-f', file])).stdout;
  return { control };
}

/** Extract the payload of an AppImage (works even when FUSE is unavailable). */
export async function extractAppImage(file: string, dest: string): Promise<void> {
  await fsp.mkdir(dest, { recursive: true });
  const absolute = path.resolve(file);
  await fsp.chmod(absolute, 0o755).catch(() => undefined);
  await runTool(absolute, ['--appimage-extract'], { cwd: dest });
}

export async function parseIni(text: string): Promise<Record<string, Record<string, string>>> {
  const result: Record<string, Record<string, string>> = {};
  let section = '';
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const sectionMatch = line.match(/^\[([^\]]+)\]$/);
    if (sectionMatch) {
      section = sectionMatch[1];
      result[section] = result[section] ?? {};
      continue;
    }
    const eq = line.indexOf('=');
    if (eq > 0 && section) {
      result[section][line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
    }
  }
  return result;
}

export async function sha256File(file: string): Promise<{ sha256: string; size: number }> {
  const crypto = await import('node:crypto');
  const hash = crypto.createHash('sha256');
  const stat = await fsp.stat(file);
  const stream = fs.createReadStream(file);
  for await (const chunk of stream) {
    hash.update(chunk as Buffer);
  }
  return { sha256: hash.digest('hex'), size: stat.size };
}

export async function listFilesRecursive(root: string): Promise<string[]> {
  const output: string[] = [];
  async function walk(dir: string): Promise<void> {
    let entries: import('node:fs').Dirent[];
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile() || entry.isSymbolicLink()) output.push(full);
    }
  }
  await walk(root);
  return output;
}

export function toPosix(relative: string): string {
  return relative.split(path.sep).join('/');
}
