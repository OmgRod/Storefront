import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { AppDefinition, LinuxFormat, LinuxSourceFormat, ReleaseRecord } from '../types.js';
import { stripMarkdown } from '../utils/markdown.js';
import {
  assertSafeArchiveEntries,
  createZip,
  dataRelativePath,
  extractAppImage,
  extractDeb,
  extractTar,
  extractZip,
  findTool,
  getAppimagetool,
  listFilesRecursive,
  parseIni,
  requireTool,
  runTool,
  toPosix,
} from './linuxTools.js';

export interface LinuxBuildMetadata {
  appSlug: string;
  appName: string;
  developerName: string;
  version: string;
  summary: string;
  description: string;
  homepage: string;
  iconUrl: string | null;
  debArch: string;
  flatpakArch: string;
  debPackage: string;
  flatpakId: string;
  flatpakRuntime: string;
  flatpakRuntimeVersion: string;
  flatpakSdk: string;
  flatpakBranch: string;
  command: string;
  executableHint: string | null;
  categories: string[];
  debDepends: string | null;
  finishArgs: string[];
  license: string | null;
  sourceCodeUrl: string | null;
}

export interface NormalizedPayload {
  dir: string;
  executable: string | null;
  executableCommand: string;
  icon: string | null;
  desktop: string | null;
  arch: string;
  sourceFormat: LinuxSourceFormat;
  sourceMetadata: Record<string, string>;
  files: string[];
}

const ELF_MAGIC = Buffer.from([0x7f, 0x45, 0x4c, 0x46]);

function sanitizeIdPart(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'app'
  );
}

export function sanitizeFlatpakId(value: string): string {
  const cleaned = value
    .replace(/[^a-zA-Z0-9_.-]+/g, '_')
    .replace(/\.+/, '.')
    .replace(/^\.+|\.+$/g, '');
  const parts = cleaned.split('.').filter(Boolean);
  if (parts.length < 3) {
    return `com.storefront.${sanitizeIdPart(cleaned || 'app')}`;
  }
  return parts.join('.');
}

export function deriveFlatpakId(app: AppDefinition, baseUrl: string): string {
  if (app.linux?.flatpakId) return sanitizeFlatpakId(app.linux.flatpakId);
  try {
    const host = new URL(baseUrl).hostname;
    const reversed = host.split('.').filter(Boolean).reverse().map(sanitizeIdPart);
    return sanitizeFlatpakId([...reversed, app.slug].join('.'));
  } catch {
    return sanitizeFlatpakId(`com.storefront.${app.slug}`);
  }
}

export function toDebArch(value: string | undefined | null): string {
  const arch = (value || '').toLowerCase();
  if (['x86_64', 'x64', 'amd64'].includes(arch)) return 'amd64';
  if (['aarch64', 'arm64', 'armv8'].includes(arch)) return 'arm64';
  if (['i386', 'i686', 'x86'].includes(arch)) return 'i386';
  if (['armv7l', 'armhf'].includes(arch)) return 'armhf';
  return 'amd64';
}

export function toFlatpakArch(value: string | undefined | null): string {
  const arch = (value || '').toLowerCase();
  if (['x86_64', 'x64', 'amd64'].includes(arch)) return 'x86_64';
  if (['aarch64', 'arm64', 'armv8'].includes(arch)) return 'aarch64';
  if (['i386', 'i686', 'x86'].includes(arch)) return 'i386';
  if (['armv7l', 'armhf'].includes(arch)) return 'armhf';
  return 'x86_64';
}

export function sanitizeDebVersion(value: string): string {
  const cleaned = value
    .replace(/^v(?=\d)/i, '')
    .replace(/[^0-9A-Za-z.+:~-]+/g, '.')
    .replace(/\.+/g, '.')
    .replace(/^\.|\.$/g, '');
  return cleaned || '0.0.0';
}

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

function desktopEscape(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/\n/g, ' ');
}

export function deriveBuildMetadata(
  app: AppDefinition,
  release: ReleaseRecord,
  baseUrl: string,
  detectedExecutable?: string | null
): LinuxBuildMetadata {
  const linux = app.linux;
  const flatpakId = deriveFlatpakId(app, baseUrl);
  const executable = detectedExecutable || linux?.executable || null;
  const commandBase = executable
    ? path.basename(executable, path.extname(executable))
    : sanitizeIdPart(app.slug);
  const command = sanitizeIdPart(commandBase).replace(/[^a-zA-Z0-9_-]/g, '_');
  const summary = (
    linux?.summary ||
    app.subtitle ||
    stripMarkdown(app.description).split('\n').find((l) => l.trim()) ||
    `${app.name} ${release.version}`
  )
    .replace(/\s+/g, ' ')
    .slice(0, 100);

  return {
    appSlug: app.slug,
    appName: app.name,
    developerName: app.developerName,
    version: release.version,
    summary,
    description: stripMarkdown(release.description || app.description) || summary,
    homepage: app.android?.sourceCodeUrl || baseUrl,
    iconUrl: app.iconUrl || null,
    debArch: toDebArch(linux?.arch),
    flatpakArch: toFlatpakArch(linux?.arch),
    debPackage: sanitizeIdPart(linux?.packageName || app.slug),
    flatpakId,
    flatpakRuntime: linux?.flatpakRuntime || 'org.freedesktop.Platform',
    flatpakRuntimeVersion: linux?.flatpakRuntimeVersion || '24.08',
    flatpakSdk: linux?.flatpakSdk || 'org.freedesktop.Sdk',
    flatpakBranch: linux?.flatpakBranch || 'stable',
    command,
    executableHint: executable,
    categories: linux?.categories?.length ? linux.categories : ['Utility'],
    debDepends: linux?.debDepends || null,
    finishArgs: linux?.finishArgs?.length
      ? linux.finishArgs
      : ['--share=network', '--socket=x11', '--socket=wayland', '--filesystem=home'],
    license: app.android?.license || null,
    sourceCodeUrl: app.android?.sourceCodeUrl || null,
  };
}

/** Identify an uploaded Linux artifact by magic bytes first, filename second. */
export async function detectSourceFormat(
  file: string,
  originalName = ''
): Promise<LinuxSourceFormat> {
  const handle = await fsp.open(file, 'r');
  let header = Buffer.alloc(512);
  try {
    const { bytesRead } = await handle.read(header, 0, header.length, 0);
    header = header.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }

  if (header.subarray(0, 8).toString('latin1') === 'flatpak\0') return 'flatpak';
  if (header.subarray(0, 8).toString('latin1') === '!<arch>\n') return 'deb';
  if (header[0] === 0x50 && header[1] === 0x4b) return 'zip';
  if (header[8] === 0x41 && header[9] === 0x49 && header[10] === 0x02) return 'appimage';
  if (header[0] === 0x1f && header[1] === 0x8b) return 'tar';
  if (header.subarray(257, 262).toString('latin1') === 'ustar') return 'tar';

  const name = originalName.toLowerCase();
  if (name.endsWith('.appimage')) return 'appimage';
  if (name.endsWith('.flatpak')) return 'flatpak';
  if (name.endsWith('.deb')) return 'deb';
  if (name.endsWith('.zip')) return 'zip';
  if (name.endsWith('.tar') || name.endsWith('.tar.gz') || name.endsWith('.tgz')) return 'tar';
  return 'unknown';
}

/** Read the ELF machine type so the generated packages use the right arch. */
async function detectElfArch(file: string): Promise<string | null> {
  try {
    const handle = await fsp.open(file, 'r');
    const header = Buffer.alloc(20);
    try {
      const { bytesRead } = await handle.read(header, 0, header.length, 0);
      if (bytesRead < 20 || !header.subarray(0, 4).equals(ELF_MAGIC)) return null;
      const machine = header.readUInt16LE(18);
      if (machine === 62) return 'amd64';
      if (machine === 183) return 'arm64';
      if (machine === 3) return 'i386';
      if (machine === 40) return 'armhf';
      return null;
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}

async function isElf(file: string): Promise<boolean> {
  try {
    const handle = await fsp.open(file, 'r');
    const header = Buffer.alloc(4);
    try {
      const { bytesRead } = await handle.read(header, 0, 4, 0);
      return bytesRead === 4 && header.equals(ELF_MAGIC);
    } finally {
      await handle.close();
    }
  } catch {
    return false;
  }
}

async function hasShebang(file: string): Promise<boolean> {
  try {
    const handle = await fsp.open(file, 'r');
    const header = Buffer.alloc(2);
    try {
      const { bytesRead } = await handle.read(header, 0, 2, 0);
      return bytesRead === 2 && header.toString('latin1') === '#!';
    } finally {
      await handle.close();
    }
  } catch {
    return false;
  }
}

function desktopExec(text: string): string | null {
  const line = text.split(/\r?\n/).find((l) => /^Exec\s*=/i.test(l));
  if (!line) return null;
  const value = line.slice(line.indexOf('=') + 1).trim();
  if (!value || value.startsWith('%')) return null;
  const first = value.split(/\s+/)[0].replace(/^["']|["']$/g, '');
  return path.basename(first) || null;
}

function desktopIcon(text: string): string | null {
  const line = text.split(/\r?\n/).find((l) => /^Icon\s*=/i.test(l));
  return line ? line.slice(line.indexOf('=') + 1).trim() || null : null;
}

async function chooseRoot(rawDir: string): Promise<string> {
  const entries = await fsp.readdir(rawDir, { withFileTypes: true });
  const dirs = entries.filter((e) => e.isDirectory());
  const files = entries.filter((e) => e.isFile());
  if (dirs.length === 1 && files.length === 0) return path.join(rawDir, dirs[0].name);
  return rawDir;
}

async function copyTree(source: string, dest: string): Promise<void> {
  await fsp.mkdir(dest, { recursive: true });
  await fsp.cp(source, dest, { recursive: true, force: true });
}

async function findDesktop(root: string, slug: string): Promise<string | null> {
  const files = await listFilesRecursive(root);
  const desktops = files.filter((f) => f.endsWith('.desktop'));
  if (desktops.length === 0) return null;
  return (
    desktops.find((f) => path.basename(f).toLowerCase().includes(slug.toLowerCase())) ??
    desktops[0]
  );
}

async function findIcon(
  root: string,
  hint: string | null,
  slug: string
): Promise<string | null> {
  const files = await listFilesRecursive(root);
  const images = files.filter((f) => /\.(png|svg|jpg|jpeg|webp)$/i.test(f));
  if (images.length === 0) return null;
  if (hint) {
    const bare = hint.replace(/\.(png|svg|jpg|jpeg|webp)$/i, '').toLowerCase();
    const match = images.find((f) => path.basename(f, path.extname(f)).toLowerCase() === bare);
    if (match) return match;
  }
  const slugMatch = images.find((f) => path.basename(f).toLowerCase().includes(slug.toLowerCase()));
  const shallowest = images
    .slice()
    .sort((a, b) => a.split(path.sep).length - b.split(path.sep).length);
  return slugMatch ?? shallowest[0];
}

async function findExecutable(
  root: string,
  options: { hints: string[]; slug: string }
): Promise<string | null> {
  const files = (await listFilesRecursive(root)).filter((f) => !f.endsWith('.desktop'));
  const relative = (f: string) => toPosix(path.relative(root, f));
  const norm = (f: string) => relative(f).toLowerCase();

  for (const hint of options.hints.filter(Boolean)) {
    const h = hint.replace(/\\/g, '/').toLowerCase();
    const exact = files.find((f) => norm(f) === h || path.basename(f).toLowerCase() === path.basename(h));
    if (exact) return relative(exact);
  }

  const byName = files.find(
    (f) => path.basename(f).toLowerCase() === options.slug.toLowerCase()
  );
  if (byName) return relative(byName);

  const appRun = files.find((f) => path.basename(f) === 'AppRun');
  if (appRun) return relative(appRun);

  const candidates = files.filter(
    (f) => !/\.(so|so\.\d+|a|o|h|txt|md|png|svg|jpg|jpeg|json|yml|yaml|desktop|desktop\.new)$/i.test(f)
  );
  for (const file of candidates) {
    if ((await isElf(file)) && (await hasShebang(file)) === false) {
      return relative(file);
    }
  }
  for (const file of candidates) {
    if (await isElf(file)) return relative(file);
  }
  for (const file of candidates) {
    if (await hasShebang(file)) return relative(file);
  }

  let mode: number | undefined;
  for (const file of candidates) {
    try {
      mode = (await fsp.stat(file)).mode;
    } catch {
      continue;
    }
    if (mode & 0o111) return relative(file);
  }
  return candidates[0] ? relative(candidates[0]) : null;
}

async function normalizeFromFlatpak(
  file: string,
  workDir: string
): Promise<{ payload: string; metadata: Record<string, string> }> {
  const repo = path.join(workDir, 'import-repo');
  const checkout = path.join(workDir, 'flatpak-checkout');
  await fsp.mkdir(repo, { recursive: true });
  await runTool('ostree', ['--repo=' + repo, 'init', '--mode=archive-z2']);
  await runTool('flatpak', ['build-import-bundle', repo, path.resolve(file)]);
  const refs = (await runTool('ostree', ['--repo=' + repo, 'refs'])).stdout
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.startsWith('app/'));
  if (refs.length === 0) throw new Error('Flatpak bundle did not contain an application ref');
  await runTool('ostree', ['--repo=' + repo, 'checkout', refs[0], checkout]);
  const metadata = await parseIni(await fsp.readFile(path.join(checkout, 'metadata'), 'utf8'));
  const flat = metadata.Application ?? {};
  const command = flat.command;
  let sourceRoot = path.join(checkout, 'files');
  if (!(await fsp.stat(sourceRoot).then((s) => s.isDirectory()).catch(() => false))) {
    sourceRoot = checkout;
  }
  return { payload: sourceRoot, metadata: flat };
}

/**
 * Turn any supported Linux artifact into one common layout: a directory with
 * an executable plus its libraries/assets. Every output format is built from
 * this directory, which is also kept for later rebuilds.
 */
export async function normalizeLinuxPayload(
  file: string,
  originalName: string,
  workDir: string,
  options: { executableHint?: string | null; slug?: string } = {}
): Promise<NormalizedPayload> {
  const slug = options.slug || 'app';
  await fsp.rm(workDir, { recursive: true, force: true });
  const rawDir = path.join(workDir, 'raw');
  const payloadDir = path.join(workDir, 'payload');
  await fsp.mkdir(rawDir, { recursive: true });

  const sourceFormat = await detectSourceFormat(file, originalName);
  let extractionRoot = rawDir;
  let sourceMetadata: Record<string, string> = {};

  if (sourceFormat === 'zip') {
    await extractZip(file, rawDir);
    extractionRoot = await chooseRoot(rawDir);
  } else if (sourceFormat === 'tar') {
    await extractTar(file, rawDir);
    extractionRoot = await chooseRoot(rawDir);
  } else if (sourceFormat === 'deb') {
    const { control } = await extractDeb(file, rawDir);
    const controlIni = await parseIni(control);
    sourceMetadata = controlIni.Control ?? {};
    extractionRoot = rawDir;
  } else if (sourceFormat === 'appimage') {
    await extractAppImage(file, rawDir);
    const extracted = path.join(rawDir, 'squashfs-root');
    extractionRoot = await fsp.stat(extracted).then((s) => s.isDirectory()).catch(() => false)
      ? extracted
      : rawDir;
  } else if (sourceFormat === 'flatpak') {
    await requireTool('flatpak');
    await requireTool('ostree');
    const result = await normalizeFromFlatpak(file, workDir);
    extractionRoot = result.payload;
    sourceMetadata = result.metadata;
  } else {
    // Unknown format: treat the file itself as the payload when it looks
    // executable, otherwise surface a useful error instead of silently
    // producing empty packages.
    const looksExecutable = (await isElf(file)) || (await hasShebang(file));
    if (!looksExecutable) {
      throw new Error(
        `Unsupported Linux artifact "${originalName || path.basename(file)}". ` +
          'Upload a .zip, .deb, .AppImage, or .flatpak file.'
      );
    }
    await fsp.mkdir(payloadDir, { recursive: true });
    await fsp.copyFile(file, path.join(payloadDir, path.basename(file)));
    extractionRoot = payloadDir;
  }

  if (extractionRoot !== payloadDir) {
    await copyTree(extractionRoot, payloadDir);
  }

  const desktop = await findDesktop(payloadDir, slug);
  let desktopText = '';
  if (desktop) {
    desktopText = await fsp.readFile(desktop, 'utf8');
    const ini = await parseIni(desktopText);
    sourceMetadata = { ...sourceMetadata, ...(ini['Desktop Entry'] ?? {}) };
  }

  const executable = await findExecutable(payloadDir, {
    hints: [
      options.executableHint ?? '',
      sourceMetadata.command ?? '',
      desktopExec(desktopText) ?? '',
      sourceMetadata.Package ?? '',
    ],
    slug,
  });

  let arch: string | null = null;
  if (executable) arch = await detectElfArch(path.join(payloadDir, ...executable.split('/')));
  if (!arch) {
    for (const file of await listFilesRecursive(payloadDir)) {
      arch = await detectElfArch(file);
      if (arch) break;
    }
  }

  const icon = await findIcon(payloadDir, desktopIcon(desktopText), slug);
  await fsp.chmod(payloadDir, 0o755);
  if (executable) {
    await fsp
      .chmod(path.join(payloadDir, ...executable.split('/')), 0o755)
      .catch(() => undefined);
  }

  const files = (await listFilesRecursive(payloadDir)).map((f) =>
    toPosix(path.relative(payloadDir, f))
  );
  assertSafeArchiveEntries(files);

  const executableCommand = executable
    ? sanitizeIdPart(path.basename(executable, path.extname(executable))).replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      )
    : sanitizeIdPart(slug).replace(/[^a-zA-Z0-9_-]/g, '_');

  return {
    dir: payloadDir,
    executable,
    executableCommand,
    icon,
    desktop,
    arch: arch ?? 'amd64',
    sourceFormat,
    sourceMetadata,
    files,
  };
}

interface IconAsset {
  file: string;
  extension: 'png' | 'svg' | 'jpg';
}

export async function resolveIconForBuild(
  payload: NormalizedPayload,
  meta: LinuxBuildMetadata,
  workDir: string
): Promise<IconAsset> {
  await fsp.mkdir(workDir, { recursive: true });
  if (payload.icon) {
    const extension = path.extname(payload.icon).slice(1).toLowerCase();
    return {
      file: path.join(payload.dir, ...payload.icon.split('/')),
      extension: (['png', 'svg', 'jpg'].includes(extension) ? extension : 'png') as IconAsset['extension'],
    };
  }

  if (meta.iconUrl && /^https?:\/\//i.test(meta.iconUrl)) {
    try {
      const response = await fetch(meta.iconUrl, { redirect: 'follow' });
      if (response.ok && response.body) {
        const contentType = response.headers.get('content-type') ?? '';
        const extension = contentType.includes('svg')
          ? 'svg'
          : contentType.includes('jpeg')
            ? 'jpg'
            : 'png';
        const target = path.join(workDir, `downloaded-icon.${extension}`);
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length > 0 && buffer.length <= 8 * 1024 * 1024) {
          await fsp.writeFile(target, buffer);
          return { file: target, extension };
        }
      }
    } catch {
      // Fall through to a generated placeholder icon.
    }
  }

  const target = path.join(workDir, 'generated-icon.svg');
  const letter = meta.appName.replace(/[^a-zA-Z0-9]/g, '').slice(0, 1).toUpperCase() || 'A';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect width="256" height="256" rx="48" fill="#4f46e5"/><text x="128" y="172" font-family="sans-serif" font-size="140" text-anchor="middle" fill="#ffffff">${letter}</text></svg>`;
  await fsp.writeFile(target, svg, 'utf8');
  return { file: target, extension: 'svg' };
}

function desktopFile(meta: LinuxBuildMetadata, iconName: string, execValue: string): string {
  return [
    '[Desktop Entry]',
    'Type=Application',
    `Name=${desktopEscape(meta.appName)}`,
    `Exec=${desktopEscape(execValue)}`,
    `Icon=${desktopEscape(iconName)}`,
    `Comment=${desktopEscape(meta.summary)}`,
    `Categories=${meta.categories.join(';')};`,
    'Terminal=false',
    'StartupNotify=true',
    '',
  ].join('\n');
}

function iconDestination(width: string, fileName: string): string {
  return `usr/share/icons/hicolor/${width}/apps/${fileName}`;
}

function chooseIconWidth(extension: string): string {
  return extension === 'svg' ? 'scalable' : '256x256';
}

async function writeWrapper(file: string, body: string): Promise<void> {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  await fsp.writeFile(file, body, 'utf8');
  await fsp.chmod(file, 0o755);
}

export async function buildZipPackage(
  payload: NormalizedPayload,
  outputFile: string
): Promise<void> {
  await createZip(payload.dir, outputFile);
}

export async function buildDebPackage(
  payload: NormalizedPayload,
  meta: LinuxBuildMetadata,
  icon: IconAsset,
  outputFile: string
): Promise<void> {
  const dpkgDeb = await requireTool('dpkg-deb');
  const workDir = path.dirname(outputFile);
  const root = path.join(workDir, 'deb-root');
  await fsp.rm(root, { recursive: true, force: true });
  await fsp.mkdir(path.join(root, 'DEBIAN'), { recursive: true });

  const packageDir = `usr/share/${meta.debPackage}`;
  await copyTree(payload.dir, path.join(root, packageDir));

  const iconName = `sf-${meta.debPackage}`;
  const iconFile = `${iconName}.${icon.extension}`;
  await fsp.mkdir(path.join(root, iconDestination(chooseIconWidth(icon.extension), '')), {
    recursive: true,
  });
  await fsp.copyFile(icon.file, path.join(root, iconDestination(chooseIconWidth(icon.extension), iconFile)));

  const desktopName = `${meta.debPackage}.desktop`;
  await fsp.mkdir(path.join(root, 'usr/share/applications'), { recursive: true });
  await fsp.writeFile(
    path.join(root, 'usr/share/applications', desktopName),
    desktopFile(meta, iconName, shellQuote(meta.debPackage)),
    'utf8'
  );

  const executable = payload.executable || payload.files[0] || '';
  const executableAbs = path.join(packageDir, ...executable.split('/'));
  const wrapper = [
    '#!/bin/sh',
    'set -e',
    `APPDIR=${shellQuote('/' + toPosix(packageDir))}`,
    `export LD_LIBRARY_PATH="$APPDIR/usr/lib:$APPDIR/lib:$APPDIR/usr/lib/x86_64-linux-gnu:\${LD_LIBRARY_PATH:-}"`,
    `exec "$APPDIR/${executable.replace(/"/g, '\\"')}" "$@"`,
    '',
  ].join('\n');
  await writeWrapper(path.join(root, 'usr/bin', meta.debPackage), wrapper);

  const descriptionLines = meta.description.split('\n').filter(Boolean);
  const control = [
    `Package: ${meta.debPackage}`,
    `Version: ${sanitizeDebVersion(meta.version)}`,
    'Section: utils',
    'Priority: optional',
    `Architecture: ${meta.debArch}`,
    `Maintainer: ${meta.developerName} <noreply@localhost>`,
    ...(meta.debDepends ? [`Depends: ${meta.debDepends}`] : []),
    `Homepage: ${meta.homepage}`,
    `Description: ${meta.summary}`,
    ...descriptionLines.map((line) => ` ${line.replace(/\s+/g, ' ').slice(0, 200)}`),
    '',
  ].join('\n');
  await fsp.writeFile(path.join(root, 'DEBIAN/control'), control, 'utf8');

  await fsp.mkdir(path.dirname(outputFile), { recursive: true });
  await runTool(dpkgDeb, ['--build', '--root-owner-group', root, outputFile]);
}

export async function buildAppImagePackage(
  payload: NormalizedPayload,
  meta: LinuxBuildMetadata,
  icon: IconAsset,
  outputFile: string
): Promise<void> {
  const tool = await getAppimagetool();
  const workDir = path.dirname(outputFile);
  const appDir = path.join(workDir, 'AppDir');
  await fsp.rm(appDir, { recursive: true, force: true });
  await fsp.mkdir(appDir, { recursive: true });
  await copyTree(payload.dir, appDir);

  const iconName = sanitizeIdPart(meta.appName);
  const iconFile = `${iconName}.${icon.extension}`;
  await fsp.copyFile(icon.file, path.join(appDir, iconFile));
  await fsp.writeFile(
    path.join(appDir, `${iconName}.desktop`),
    desktopFile(meta, iconName, 'AppRun'),
    'utf8'
  );

  const executable = payload.executable || payload.files[0] || '';
  await writeWrapper(
    path.join(appDir, 'AppRun'),
    [
      '#!/bin/sh',
      'set -e',
      'HERE="$(dirname "$(readlink -f "$0")")"',
      `export LD_LIBRARY_PATH="$HERE/usr/lib:$HERE/lib:$HERE/usr/lib/x86_64-linux-gnu:\${LD_LIBRARY_PATH:-}"`,
      `exec "$HERE/${executable.replace(/"/g, '\\"')}" "$@"`,
      '',
    ].join('\n')
  );

  await fsp.mkdir(path.dirname(outputFile), { recursive: true });
  await runTool(tool, [appDir, outputFile], {
    env: {
      ARCH: meta.flatpakArch,
      ...(process.env.APPIMAGE_UPDATE_INFO
        ? { UPDATE_INFORMATION: process.env.APPIMAGE_UPDATE_INFO }
        : {}),
    },
  });
}

export async function buildFlatpakPackage(
  payload: NormalizedPayload,
  meta: LinuxBuildMetadata,
  icon: IconAsset,
  outputFile: string,
  repoDir: string
): Promise<void> {
  const flatpak = await requireTool('flatpak');
  const ostree = await requireTool('ostree');
  const workDir = path.dirname(outputFile);
  const appDir = path.join(workDir, 'flatpak-app');
  await fsp.rm(appDir, { recursive: true, force: true });
  await fsp.mkdir(path.join(appDir, 'files'), { recursive: true });
  await fsp.mkdir(path.join(appDir, 'files/share'), { recursive: true });
  await copyTree(payload.dir, path.join(appDir, 'files'));

  const iconName = meta.flatpakId;
  const iconFile = `${iconName}.${icon.extension}`;
  const iconRelative = iconDestination(chooseIconWidth(icon.extension), iconFile);
  await fsp.mkdir(path.join(appDir, 'files', path.dirname(iconRelative)), { recursive: true });
  await fsp.copyFile(icon.file, path.join(appDir, 'files', iconRelative));
  await fsp.mkdir(path.join(appDir, 'files/share/applications'), { recursive: true });
  await fsp.writeFile(
    path.join(appDir, 'files/share/applications', `${meta.flatpakId}.desktop`),
    desktopFile(meta, iconName, `/app/bin/${meta.command}`),
    'utf8'
  );

  const executable = payload.executable || payload.files[0] || '';
  await writeWrapper(
    path.join(appDir, 'files/bin', meta.command),
    [
      '#!/bin/sh',
      'set -e',
      `export LD_LIBRARY_PATH="/app/lib:/app/usr/lib:/app/${path.posix.dirname(executable)}:\${LD_LIBRARY_PATH:-}"`,
      `exec "/app/${executable.replace(/"/g, '\\"')}" "$@"`,
      '',
    ].join('\n')
  );

  await fsp.writeFile(
    path.join(appDir, 'metadata'),
    [
      '[Application]',
      `name=${meta.flatpakId}`,
      `runtime=${meta.flatpakRuntime}/${meta.flatpakArch}/${meta.flatpakRuntimeVersion}`,
      `sdk=${meta.flatpakSdk}/${meta.flatpakArch}/${meta.flatpakRuntimeVersion}`,
      `command=${meta.command}`,
      '',
      '[Runtime]',
      `name=${meta.flatpakId}.Debug`,
      `runtime=${meta.flatpakRuntime}/${meta.flatpakArch}/${meta.flatpakRuntimeVersion}`,
      `sdk=${meta.flatpakSdk}/${meta.flatpakArch}/${meta.flatpakRuntimeVersion}`,
      '',
    ].join('\n'),
    'utf8'
  );

  await runTool(flatpak, [
    'build-finish',
    '--command=' + meta.command,
    ...meta.finishArgs,
    appDir,
  ]);

  await fsp.mkdir(repoDir, { recursive: true });
  const configPath = path.join(repoDir, 'config');
  if (!(await fsp.stat(configPath).then(() => true).catch(() => false))) {
    await runTool(ostree, [`--repo=${repoDir}`, 'init', '--mode=archive-z2']);
  }

  await runTool(flatpak, [
    'build-export',
    `--arch=${meta.flatpakArch}`,
    repoDir,
    appDir,
    meta.flatpakBranch,
  ]);

  await fsp.mkdir(path.dirname(outputFile), { recursive: true });
  await runTool(flatpak, [
    'build-bundle',
    repoDir,
    outputFile,
    meta.flatpakId,
    meta.flatpakBranch,
    '--runtime-repo=https://dl.flathub.org/repo/flathub.flatpakrepo',
  ]);
}

/** Refresh the ostree summary so the served flatpak repo is installable. */
export async function refreshFlatpakRepo(repoDir: string): Promise<void> {
  const flatpak = await findTool('flatpak');
  if (!flatpak) return;
  await fsp.mkdir(repoDir, { recursive: true });
  const configPath = path.join(repoDir, 'config');
  if (!(await fsp.stat(configPath).then(() => true).catch(() => false))) {
    await runTool('ostree', [`--repo=${repoDir}`, 'init', '--mode=archive-z2']);
    return;
  }
  await runTool(flatpak, ['build-update-repo', repoDir]);
}

export function buildFileName(
  format: LinuxFormat,
  meta: LinuxBuildMetadata
): string {
  const version = sanitizeDebVersion(meta.version);
  switch (format) {
    case 'zip':
      return `${meta.appSlug}-${version}-${meta.flatpakArch}.zip`;
    case 'deb':
      return `${meta.debPackage}_${version}_${meta.debArch}.deb`;
    case 'appimage':
      return `${meta.appName.replace(/[^a-zA-Z0-9._-]+/g, '_')}-${version}-${meta.flatpakArch}.AppImage`;
    case 'flatpak':
      return `${meta.flatpakId}-${version}-${meta.flatpakArch}.flatpak`;
  }
}

export function relativeToDataDir(dataDir: string, absolute: string): string {
  return dataRelativePath(dataDir, absolute);
}

export function flatpakRef(
  meta: LinuxBuildMetadata,
  baseUrl: string,
  storeName: string
): string {
  return [
    '[Flatpak Ref]',
    `Name=${meta.flatpakId}`,
    `Title=${desktopEscape(meta.appName)} from ${desktopEscape(storeName)}`,
    `Branch=${meta.flatpakBranch}`,
    `Url=${baseUrl}/flatpak/repo/`,
    'RuntimeRepo=https://dl.flathub.org/repo/flathub.flatpakrepo',
    'IsRuntime=false',
    '',
  ].join('\n');
}

export function flatpakRepoFile(storeName: string, repoUrl: string): string {
  return [
    '[Flatpak Repo]',
    `Title=${desktopEscape(storeName)} Flatpak Repository`,
    `Url=${repoUrl}`,
    'NoGPGVerify=true',
    '',
  ].join('\n');
}

export function flatpakInstallScript(
  meta: LinuxBuildMetadata,
  baseUrl: string,
  storeName: string
): string {
  const remote = storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'storefront';
  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    `REMOTE=${shellQuote(remote)}`,
    `if ! flatpak remote-list --no-details | grep -qx "$REMOTE"; then`,
    `  flatpak remote-add --no-gpg-verify "$REMOTE" ${shellQuote(baseUrl + '/flatpak/repo/')}`,
    'fi',
    `flatpak install -y "$REMOTE" ${shellQuote(meta.flatpakId)}`,
    '',
  ].join('\n');
}

export function cryptoHash(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}
