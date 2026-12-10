import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { getStoreConfig } from '../config.js';
import { listAppsFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { ReleaseRecord } from '../types.js';
import { getLatestBuildsByApp } from './linuxBuilds.js';
import { sanitizeDebVersion, toDebArch } from './linuxFormats.js';
import { stripMarkdown } from '../utils/markdown.js';

function sanitizePackageName(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'app'
  );
}

export async function buildAptPackages(arch: string): Promise<string> {
  const apps = await listAppsFromDb();
  const linuxApps = apps.filter(
    (a) => a.linux?.enabled && toDebArch(a.linux.arch) === arch
  );

  if (linuxApps.length === 0) {
    return '';
  }

  const { rows: releases } = await pool.query<ReleaseRecord>(
    `SELECT DISTINCT ON (app_slug)
            id, app_slug, platform, version, version_code, title, description,
            min_os_version, file_name, file_size, sha256, external_url, created_at
     FROM releases
     WHERE platform = 'linux'
     ORDER BY app_slug, created_at DESC`
  );

  const releaseBySlug = new Map<string, ReleaseRecord>();
  for (const rel of releases) {
    releaseBySlug.set(rel.app_slug, rel);
  }
  const buildsByApp = await getLatestBuildsByApp();

  const stanzas: string[] = [];
  for (const app of linuxApps) {
    const rel = releaseBySlug.get(app.slug);
    if (!rel) continue;

    const pkgName = sanitizePackageName(app.linux?.packageName || app.slug);
    const pkgArch = toDebArch(app.linux?.arch);
    const desc = stripMarkdown(app.subtitle || app.description || app.name).replace(/\s+/g, ' ').trim();
    const debBuild = buildsByApp.get(`${app.slug}:deb`);
    const fileName = debBuild?.file_name ?? rel.file_name;
    const fileSize = debBuild?.file_size ?? rel.file_size;
    const sha256 = debBuild?.sha256 ?? rel.sha256;
    const version = sanitizeDebVersion(debBuild?.version ?? rel.version);

    stanzas.push(
      [
        `Package: ${pkgName}`,
        `Version: ${version}`,
        `Architecture: ${pkgArch}`,
        `Maintainer: ${app.developerName}`,
        `Filename: pool/main/${app.slug}/${fileName}`,
        `Size: ${fileSize}`,
        `SHA256: ${sha256}`,
        `Description: ${desc}`,
      ].join('\n')
    );
  }

  return stanzas.length > 0 ? stanzas.join('\n\n') + '\n' : '';
}

export async function buildAptPackagesGz(arch: string): Promise<Buffer> {
  const packagesText = await buildAptPackages(arch);
  return zlib.gzipSync(Buffer.from(packagesText, 'utf8'));
}

export async function buildAptRelease(): Promise<string> {
  const config = getStoreConfig();
  const arches = ['amd64', 'arm64', 'all'];

  const md5Lines: string[] = [];
  const sha256Lines: string[] = [];

  for (const arch of arches) {
    const plain = Buffer.from(await buildAptPackages(arch), 'utf8');
    const gz = zlib.gzipSync(plain);

    const files: Array<{ relPath: string; buf: Buffer }> = [
      { relPath: `main/binary-${arch}/Packages`, buf: plain },
      { relPath: `main/binary-${arch}/Packages.gz`, buf: gz },
    ];

    for (const f of files) {
      const md5 = crypto.createHash('md5').update(f.buf).digest('hex');
      const sha256 = crypto.createHash('sha256').update(f.buf).digest('hex');
      md5Lines.push(` ${md5} ${f.buf.length} ${f.relPath}`);
      sha256Lines.push(` ${sha256} ${f.buf.length} ${f.relPath}`);
    }
  }

  return [
    `Origin: ${config.storeName}`,
    `Label: ${config.storeName}`,
    'Suite: stable',
    'Codename: stable',
    `Date: ${new Date().toUTCString()}`,
    `Architectures: ${arches.join(' ')}`,
    'Components: main',
    `Description: ${config.storeDescription}`,
    'MD5Sum:',
    ...md5Lines,
    'SHA256:',
    ...sha256Lines,
    '',
  ].join('\n');
}
