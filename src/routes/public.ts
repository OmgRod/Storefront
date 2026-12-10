import { FastifyInstance } from 'fastify';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { env, getStoreConfig } from '../config.js';
import { listAppsFromDb } from '../db/apps.js';
import { pool } from '../db/index.js';
import { buildAptPackages, buildAptPackagesGz, buildAptRelease } from '../services/apt.js';
import {
  flatpakRepoUrl,
  getFlatpakPackage,
  listFlatpakPackages,
  renderFlatpakInstallScript,
  renderFlatpakRef,
  renderFlatpakRepoFile,
} from '../services/flatpak.js';
import { buildHomebrewCask } from '../services/homebrew.js';
import {
  getBuildById,
  getBuildsForApp,
  getLatestBuildsByApp,
  LINUX_FORMATS,
  resolveBuildPath,
} from '../services/linuxBuilds.js';
import { buildScoopBucketIndex, buildScoopManifest, getScoopRepoDir } from '../services/scoop.js';
import { getLocalReleasePath } from '../services/releasePaths.js';
import { LinuxBuildRecord, ReleaseRecord } from '../types.js';

const BUILD_CONTENT_TYPES: Record<string, string> = {
  zip: 'application/zip',
  deb: 'application/vnd.debian.binary-package',
  appimage: 'application/x-executable',
  flatpak: 'application/octet-stream',
};

function buildDownloadUrl(build: LinuxBuildRecord, baseUrl: string): string {
  return `${baseUrl}/api/public/linux/builds/${build.id}/download`;
}

function linuxFormatInfo(build: LinuxBuildRecord | undefined, baseUrl: string) {
  if (!build) return null;
  return {
    id: build.id,
    format: build.format,
    fileName: build.file_name,
    version: build.version,
    fileSize: build.file_size,
    sha256: build.sha256,
    status: build.status,
    arch: build.arch,
    url: buildDownloadUrl(build, baseUrl),
  };
}

function linuxMetadataFor(builds: LinuxBuildRecord[], config: ReturnType<typeof getStoreConfig>, packageName: string, arch: string) {
  const formats: Record<string, ReturnType<typeof linuxFormatInfo>> = {};
  for (const format of LINUX_FORMATS) {
    formats[format] = linuxFormatInfo(
      builds.find((build) => build.format === format),
      config.baseUrl
    );
  }
  const flatpakBuild = builds.find((build) => build.format === 'flatpak' && build.status === 'ready');
  return {
    packageName,
    arch,
    aptRepoUrl: `${config.baseUrl}/apt`,
    flatpakRepoUrl: flatpakRepoUrl(),
    formats,
    flatpak: flatpakBuild
      ? {
          bundleUrl: buildDownloadUrl(flatpakBuild, config.baseUrl),
          refUrl: `${config.baseUrl}/flatpak/${encodeURIComponent(flatpakBuild.app_slug)}.flatpakref`,
          installUrl: `${config.baseUrl}/flatpak/install/${encodeURIComponent(flatpakBuild.app_slug)}.sh`,
        }
      : null,
  };
}

export async function publicRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/health', async () => {
    await pool.query('SELECT 1');
    return { status: 'ok' };
  });

  fastify.get('/api/public/fdroid-qr.svg', async (_request, reply) => {
    const config = getStoreConfig();
    const fdroidUrl = `${config.baseUrl}/fdroid/repo`;
    const svg = await QRCode.toString(fdroidUrl, {
      type: 'svg',
      margin: 1,
      width: 240,
      color: { dark: '#000000', light: '#ffffff' },
    });
    return reply.type('image/svg+xml').send(svg);
  });

  fastify.get<{ Params: { id: string } }>(
    '/api/public/releases/:id/download',
    async (request, reply) => {
      const id = Number(request.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.code(400).send({ error: 'Invalid release ID' });
      }

      const { rows } = await pool.query<ReleaseRecord>(
        `SELECT id, app_slug, platform, version, version_code, title, description,
                min_os_version, file_name, file_size, sha256, external_url, created_at
         FROM releases
         WHERE id = $1`,
        [id]
      );
      const rel = rows[0];
      if (!rel) {
        return reply.code(404).send({ error: 'Release not found' });
      }

      if (rel.external_url) {
        try {
          const parsed = new URL(rel.external_url);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return reply.redirect(rel.external_url);
          }
        } catch {
          // Fall through to 400
        }
        return reply.code(400).send({ error: 'Invalid external release URL' });
      }

      const filePath = getLocalReleasePath(rel);
      try {
        await fsp.access(filePath);
      } catch {
        return reply.code(404).send({ error: 'Release file not found on disk' });
      }

      const safeFilename = path.basename(rel.file_name).replace(/["\r\n\\]/g, '');
      reply.header('Content-Disposition', `attachment; filename="${safeFilename}"`);
      return reply.send(fs.createReadStream(filePath));
    }
  );

  // --- Linux converted formats & Flatpak repository ---
  fastify.get<{ Params: { id: string } }>(
    '/api/public/linux/builds/:id/download',
    async (request, reply) => {
      const id = Number(request.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return reply.code(400).send({ error: 'Invalid build ID' });
      }
      const build = await getBuildById(id);
      if (!build || build.status !== 'ready') {
        return reply.code(404).send({ error: 'Linux build not found' });
      }
      if (build.external_url) {
        try {
          const parsed = new URL(build.external_url);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return reply.redirect(build.external_url);
          }
        } catch {
          // Fall through to 400.
        }
        return reply.code(400).send({ error: 'Invalid external build URL' });
      }
      const filePath = resolveBuildPath(build);
      if (!filePath || !(await fsp.access(filePath).then(() => true).catch(() => false))) {
        return reply.code(404).send({ error: 'Linux build file not found on disk' });
      }
      const safeFileName = path.basename(build.file_name).replace(/["\r\n\\]/g, '');
      reply.header('Content-Disposition', `attachment; filename="${safeFileName}"`);
      return reply
        .type(BUILD_CONTENT_TYPES[build.format] ?? 'application/octet-stream')
        .send(fs.createReadStream(filePath));
    }
  );

  fastify.get<{ Params: { slug: string } }>('/api/public/linux/apps/:slug/builds', async (request, reply) => {
    const config = getStoreConfig();
    const builds = await getBuildsForApp(request.params.slug);
    if (builds.length === 0) {
      return reply.code(404).send({ error: 'No Linux builds found for this app' });
    }
    return { builds: builds.map((build) => linuxFormatInfo(build, config.baseUrl)) };
  });

  fastify.get('/flatpak', async (_request, reply) => {
    const config = getStoreConfig();
    const packages = await listFlatpakPackages();
    return reply
      .type('text/plain; charset=utf-8')
      .send(
        [
          `${config.storeName} Flatpak Repository`,
          '',
          `Repo: ${flatpakRepoUrl()}`,
          `Repo file: ${config.baseUrl}/flatpak/store.flatpakrepo`,
          '',
          ...packages.flatMap((pkg) => [
            `${pkg.app.name} (${pkg.meta.flatpakId})`,
            `  Ref: ${config.baseUrl}/flatpak/${encodeURIComponent(pkg.app.slug)}.flatpakref`,
            `  Install: curl -fsSL ${config.baseUrl}/flatpak/install/${encodeURIComponent(pkg.app.slug)}.sh | bash`,
            `  Bundle: ${buildDownloadUrl(pkg.build, config.baseUrl)}`,
            '',
          ]),
        ].join('\n')
      );
  });

  fastify.get('/flatpak/store.flatpakrepo', async (_request, reply) => {
    return reply.type('text/plain; charset=utf-8').send(renderFlatpakRepoFile());
  });

  fastify.get<{ Params: { slug: string } }>('/flatpak/:slug.flatpakref', async (request, reply) => {
    const pkg = await getFlatpakPackage(request.params.slug);
    if (!pkg) {
      return reply.code(404).send({ error: 'Flatpak app not found' });
    }
    return reply.type('text/plain; charset=utf-8').send(renderFlatpakRef(pkg));
  });

  fastify.get<{ Params: { slug: string } }>(
    '/flatpak/install/:slug.sh',
    async (request, reply) => {
      const pkg = await getFlatpakPackage(request.params.slug);
      if (!pkg) {
        return reply.code(404).send({ error: 'Flatpak app not found' });
      }
      return reply
        .type('text/x-shellscript; charset=utf-8')
        .send(renderFlatpakInstallScript(pkg));
    }
  );

  fastify.get('/api/public/flatpak/apps', async () => {
    const config = getStoreConfig();
    const packages = await listFlatpakPackages();
    return {
      repoUrl: flatpakRepoUrl(),
      repoFileUrl: `${config.baseUrl}/flatpak/store.flatpakrepo`,
      apps: packages.map((pkg) => ({
        slug: pkg.app.slug,
        name: pkg.app.name,
        id: pkg.meta.flatpakId,
        branch: pkg.meta.flatpakBranch,
        version: pkg.build.version,
        refUrl: `${config.baseUrl}/flatpak/${encodeURIComponent(pkg.app.slug)}.flatpakref`,
        installUrl: `${config.baseUrl}/flatpak/install/${encodeURIComponent(pkg.app.slug)}.sh`,
        bundleUrl: buildDownloadUrl(pkg.build, config.baseUrl),
      })),
    };
  });

  // --- Windows Scoop Bucket ---
  const serveScoopGit = async (request: { params: { '*': string } }, reply: any) => {
    const relPath = request.params['*'] || '';
    const gitRoot = path.resolve(getScoopRepoDir(), '.git');
    const targetPath = path.resolve(gitRoot, relPath);
    if (!targetPath.startsWith(gitRoot + path.sep) && targetPath !== gitRoot) {
      return reply.code(403).send({ error: 'Forbidden' });
    }
    try {
      const stat = await fsp.stat(targetPath);
      if (stat.isDirectory()) {
        return reply.code(404).send({ error: 'Not found' });
      }
      return reply.send(fs.createReadStream(targetPath));
    } catch {
      return reply.code(404).send({ error: 'Not found' });
    }
  };
  fastify.get<{ Params: { '*': string } }>('/scoop.git/*', serveScoopGit);
  fastify.get<{ Params: { '*': string } }>('/scoop/bucket.git/*', serveScoopGit);

  fastify.get('/scoop/index.json', async () => {
    return buildScoopBucketIndex();
  });

  fastify.get<{ Params: { slug: string } }>('/scoop/:slug.json', async (request, reply) => {
    const manifest = await buildScoopManifest(request.params.slug);
    if (!manifest) {
      return reply.code(404).send({ error: 'Scoop manifest not found' });
    }
    return reply.type('application/json').send(manifest);
  });

  fastify.get<{ Params: { slug: string } }>('/scoop/bucket/:slug.json', async (request, reply) => {
    const manifest = await buildScoopManifest(request.params.slug);
    if (!manifest) {
      return reply.code(404).send({ error: 'Scoop manifest not found' });
    }
    return reply.type('application/json').send(manifest);
  });

  // --- macOS Homebrew Cask ---
  fastify.get('/homebrew', async (_request, reply) => {
    const config = getStoreConfig();
    const apps = await listAppsFromDb();
    const macApps = apps.filter((a) => a.macos?.enabled);
    const lines = [
      `${config.storeName} Homebrew Casks`,
      '',
      ...macApps.map((a) => {
        const token = a.macos?.caskToken || a.slug;
        return `- ${a.name} (${token}): curl -fsSL ${config.baseUrl}/homebrew/install/${encodeURIComponent(token)}.sh | bash`;
      }),
      '',
    ];
    return reply.type('text/plain; charset=utf-8').send(lines.join('\n'));
  });

  fastify.get<{ Params: { token: string } }>(
    '/homebrew/install/:token.sh',
    async (request, reply) => {
      const token = request.params.token;
      const cask = await buildHomebrewCask(token);
      if (!cask) {
        return reply.code(404).send({ error: 'Homebrew cask not found' });
      }
      const config = getStoreConfig();
      const safeToken = token.replace(/[^a-zA-Z0-9._-]/g, '_');
      const script = [
        '#!/usr/bin/env bash',
        'set -euo pipefail',
        `TMP_RB="/tmp/${safeToken}.rb"`,
        `curl -fsSL "${config.baseUrl}/homebrew/Casks/${encodeURIComponent(token)}.rb" -o "$TMP_RB"`,
        'brew install --cask "$TMP_RB"',
        'rm -f "$TMP_RB"',
        '',
      ].join('\n');
      return reply.type('text/x-shellscript; charset=utf-8').send(script);
    }
  );

  fastify.get<{ Params: { token: string } }>('/homebrew/Casks/:token.rb', async (request, reply) => {
    const cask = await buildHomebrewCask(request.params.token);
    if (!cask) {
      return reply.code(404).send({ error: 'Homebrew cask not found' });
    }
    return reply.type('text/plain; charset=utf-8').send(cask);
  });

  fastify.get<{ Params: { token: string } }>('/homebrew/:token.rb', async (request, reply) => {
    const cask = await buildHomebrewCask(request.params.token);
    if (!cask) {
      return reply.code(404).send({ error: 'Homebrew cask not found' });
    }
    return reply.type('text/plain; charset=utf-8').send(cask);
  });

  // --- Linux APT Repository ---
  const sendAptInfo = async (_request: unknown, reply: { type: (t: string) => { send: (b: string) => unknown } }) => {
    const config = getStoreConfig();
    return reply.type('text/plain; charset=utf-8').send(
      [
        `${config.storeName} APT Repository`,
        '',
        'Add this repository:',
        `  echo "deb [trusted=yes] ${config.baseUrl}/apt stable main" | sudo tee /etc/apt/sources.list.d/storefront.list`,
        '  sudo apt update',
        '',
        `Release: ${config.baseUrl}/apt/dists/stable/Release`,
        `Packages (amd64): ${config.baseUrl}/apt/dists/stable/main/binary-amd64/Packages`,
        `Packages (arm64): ${config.baseUrl}/apt/dists/stable/main/binary-arm64/Packages`,
        '',
      ].join('\n')
    );
  };
  fastify.get('/apt', sendAptInfo);
  fastify.get('/apt/', sendAptInfo);

  fastify.get('/apt/setup.sh', async (_request, reply) => {
    const config = getStoreConfig();
    const safeName = config.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'storefront';
    const script = [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      `echo "Adding ${config.storeName} APT repository..."`,
      `echo "deb [trusted=yes] ${config.baseUrl}/apt stable main" | sudo tee /etc/apt/sources.list.d/${safeName}.list > /dev/null`,
      'sudo apt-get update',
      `echo "Done! You can now install packages with: sudo apt install <package-name>"`,
      '',
    ].join('\n');
    return reply.type('text/x-shellscript; charset=utf-8').send(script);
  });

  fastify.get('/apt/dists/stable/Release', async (_request, reply) => {
    const releaseText = await buildAptRelease();
    return reply.type('text/plain; charset=utf-8').send(releaseText);
  });

  fastify.get<{ Params: { arch: string } }>(
    '/apt/dists/stable/main/binary-:arch/Packages',
    async (request, reply) => {
      const packagesText = await buildAptPackages(request.params.arch);
      return reply.type('text/plain; charset=utf-8').send(packagesText);
    }
  );

  fastify.get<{ Params: { arch: string } }>(
    '/apt/dists/stable/main/binary-:arch/Packages.gz',
    async (request, reply) => {
      const gz = await buildAptPackagesGz(request.params.arch);
      return reply.type('application/gzip').send(gz);
    }
  );

  fastify.get<{ Params: { appSlug: string; fileName: string } }>(
    '/apt/pool/main/:appSlug/:fileName',
    async (request, reply) => {
      const { appSlug, fileName } = request.params;
      const { rows } = await pool.query<ReleaseRecord>(
        `SELECT id, app_slug, platform, version, version_code, title, description,
                min_os_version, file_name, file_size, sha256, external_url, created_at
         FROM releases
         WHERE app_slug = $1 AND platform = 'linux' AND file_name = $2
         ORDER BY created_at DESC
         LIMIT 1`,
        [appSlug, fileName]
      );
      const rel = rows[0];

      if (!rel) {
        const { rows: buildRows } = await pool.query<{
          external_url: string | null;
          storage_path: string | null;
        }>(
          `SELECT external_url, storage_path FROM linux_builds
           WHERE app_slug = $1 AND format = 'deb' AND status = 'ready' AND file_name = $2
           ORDER BY created_at DESC LIMIT 1`,
          [appSlug, fileName]
        );
        const build = buildRows[0];
        if (!build) {
          return reply.code(404).send({ error: 'Package not found' });
        }
        if (build.external_url && /^https?:\/\//i.test(build.external_url)) {
          return reply.redirect(build.external_url);
        }
        const buildPath = build.storage_path
          ? path.resolve(env.dataDir, build.storage_path)
          : '';
        if (
          !buildPath.startsWith(path.resolve(env.dataDir) + path.sep) ||
          !(await fsp.access(buildPath).then(() => true).catch(() => false))
        ) {
          return reply.code(404).send({ error: 'Package file not found on disk' });
        }
        reply.header('Content-Disposition', `attachment; filename="${path.basename(fileName)}"`);
        return reply.type('application/vnd.debian.binary-package').send(fs.createReadStream(buildPath));
      }

      if (rel.external_url) {
        const parsed = new URL(rel.external_url);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return reply.redirect(rel.external_url);
        }
        return reply.code(400).send({ error: 'Invalid external release URL' });
      }
      const filePath = getLocalReleasePath(rel);
      try {
        await fsp.access(filePath);
      } catch {
        return reply.code(404).send({ error: 'Package file not found on disk' });
      }
      reply.header('Content-Disposition', `attachment; filename="${rel.file_name}"`);
      return reply.type('application/vnd.debian.binary-package').send(fs.createReadStream(filePath));
    }
  );

  fastify.get<{ Params: { slug: string } }>('/api/public/apps/:slug', async (request, reply) => {
    const config = getStoreConfig();
    const dbApps = await listAppsFromDb();
    const app = dbApps.find((a) => a.slug === request.params.slug);
    if (!app) {
      return reply.code(404).send({ error: 'App not found' });
    }

    const { rows: releases } = await pool.query<ReleaseRecord>(
      `SELECT id, app_slug, platform, version, version_code, title, description,
              min_os_version, file_name, file_size, sha256, external_url, created_at
       FROM releases
       WHERE app_slug = $1
       ORDER BY created_at DESC`,
      [app.slug]
    );

    const linuxBuilds = await getBuildsForApp(app.slug);
    const latestLinuxVersion = linuxBuilds[0]?.version;
    const latestLinuxBuilds = linuxBuilds.filter((b) => b.version === latestLinuxVersion);

    const { rows: newsRows } = await pool.query(
      `SELECT id, identifier, title, caption, content, date, tint_color, image_url, url, app_slug, notify, created_at
       FROM news
       ORDER BY date DESC, created_at DESC
       LIMIT 20`
    );

    return {
      store: {
        baseUrl: config.baseUrl,
        name: config.storeName,
        bucketName:
          config.storeName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'storefront',
        altstoreUrl: `${config.baseUrl}/altstore/index.json`,
        fdroidUrl: `${config.baseUrl}/fdroid/repo`,
      },
      app: {
        slug: app.slug,
        name: app.name,
        developerName: app.developerName,
        subtitle: app.subtitle,
        description: app.description,
        iconUrl: app.iconUrl,
        tintColor: app.tintColor ?? config.tintColor ?? '#4F46E5',
        screenshotUrls: app.screenshotUrls ?? [],
        youtubeTrailers: app.youtubeTrailers ?? [],
        ios: app.ios?.enabled
          ? { bundleIdentifier: app.ios.bundleIdentifier }
          : null,
        android: app.android?.enabled
          ? {
              packageName: app.android.packageName,
              categories: app.android.categories ?? [],
              license: app.android.license ?? null,
              sourceCodeUrl: app.android.sourceCodeUrl ?? null,
            }
          : null,
        windows: app.windows?.enabled
          ? {
              bin: app.windows.bin ?? null,
              scoopManifestUrl: `${config.baseUrl}/scoop/${encodeURIComponent(app.slug)}.json`,
            }
          : null,
        macos: app.macos?.enabled
          ? {
              caskToken: app.macos.caskToken || app.slug,
              appName: app.macos.appName ?? null,
              homebrewCaskUrl: `${config.baseUrl}/homebrew/Casks/${encodeURIComponent(app.macos.caskToken || app.slug)}.rb`,
            }
          : null,
        linux: app.linux?.enabled
          ? linuxMetadataFor(
              latestLinuxBuilds,
              config,
              app.linux.packageName || app.slug,
              app.linux.arch || 'amd64'
            )
          : null,
      },
      releases,
    };
  });

  fastify.get('/api/public/catalog', async () => {
    const config = getStoreConfig();
    const dbApps = await listAppsFromDb();

    const { rows: latestReleases } = await pool.query<ReleaseRecord>(
      `SELECT DISTINCT ON (app_slug, platform)
              id, app_slug, platform, version, version_code, title, description,
              min_os_version, file_name, file_size, sha256, external_url, created_at
       FROM releases
       ORDER BY app_slug, platform, created_at DESC`
    );

    const releaseMap = new Map<string, ReleaseRecord>();
    for (const rel of latestReleases) {
      releaseMap.set(`${rel.app_slug}:${rel.platform}`, rel);
    }

    const latestBuilds = await getLatestBuildsByApp();

    const apps = dbApps.map((app) => ({
      slug: app.slug,
      name: app.name,
      developerName: app.developerName,
      subtitle: app.subtitle,
      description: app.description,
      iconUrl: app.iconUrl,
      tintColor: app.tintColor ?? config.tintColor ?? '#4F46E5',
      youtubeTrailers: app.youtubeTrailers ?? [],
      ios: app.ios?.enabled
        ? {
            bundleIdentifier: app.ios.bundleIdentifier,
            latest: releaseMap.get(`${app.slug}:ios`) ?? null,
          }
        : null,
      android: app.android?.enabled
        ? {
            packageName: app.android.packageName,
            license: app.android.license ?? null,
            sourceCodeUrl: app.android.sourceCodeUrl ?? null,
            latest: releaseMap.get(`${app.slug}:android`) ?? null,
          }
        : null,
      windows: app.windows?.enabled
        ? {
            bin: app.windows.bin ?? null,
            scoopManifestUrl: `${config.baseUrl}/scoop/${encodeURIComponent(app.slug)}.json`,
            latest: releaseMap.get(`${app.slug}:windows`) ?? null,
          }
        : null,
      macos: app.macos?.enabled
        ? {
            caskToken: app.macos.caskToken || app.slug,
            appName: app.macos.appName ?? null,
            homebrewCaskUrl: `${config.baseUrl}/homebrew/Casks/${encodeURIComponent(app.macos.caskToken || app.slug)}.rb`,
            latest: releaseMap.get(`${app.slug}:macos`) ?? null,
          }
        : null,
      linux: app.linux?.enabled
        ? {
            packageName: app.linux.packageName || app.slug,
            arch: app.linux.arch || 'amd64',
            aptRepoUrl: `${config.baseUrl}/apt`,
            latest: releaseMap.get(`${app.slug}:linux`) ?? null,
            formats: Object.fromEntries(
              LINUX_FORMATS.map((format) => {
                const build = latestBuilds.get(`${app.slug}:${format}`);
                return [format, linuxFormatInfo(build, config.baseUrl)];
              })
            ),
            flatpak: latestBuilds.has(`${app.slug}:flatpak`)
              ? {
                  bundleUrl: buildDownloadUrl(
                    latestBuilds.get(`${app.slug}:flatpak`) as LinuxBuildRecord,
                    config.baseUrl
                  ),
                  refUrl: `${config.baseUrl}/flatpak/${encodeURIComponent(app.slug)}.flatpakref`,
                  installUrl: `${config.baseUrl}/flatpak/install/${encodeURIComponent(app.slug)}.sh`,
                }
              : null,
          }
        : null,
    }));

    const { rows: newsRows } = await pool.query(
      `SELECT id, identifier, title, caption, content, date, tint_color, image_url, url, app_slug, notify, created_at
       FROM news
       ORDER BY date DESC, created_at DESC
       LIMIT 20`
    );

    return {
      store: {
        baseUrl: config.baseUrl,
        name: config.storeName,
        bucketName:
          config.storeName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'storefront',
        subtitle: config.storeSubtitle,
        description: config.storeDescription,
        iconUrl: config.storeIconUrl,
        headerUrl: config.storeHeaderUrl || null,
        tintColor: config.tintColor ?? '#4F46E5',
        altstoreUrl: `${config.baseUrl}/altstore/index.json`,
        fdroidUrl: `${config.baseUrl}/fdroid/repo`,
        scoopUrl: `${config.baseUrl}/scoop/index.json`,
        aptUrl: `${config.baseUrl}/apt`,
      },
      apps,
      news: newsRows,
    };
  });

  fastify.get<{ Params: { identifier: string } }>('/api/public/news/:identifier', async (request, reply) => {
    const config = getStoreConfig();
    const param = request.params.identifier;
    const { rows } = await pool.query(
      `SELECT id, identifier, title, caption, content, date, tint_color, image_url, url, app_slug, notify, created_at
       FROM news
       WHERE identifier = $1 OR id::text = $1`,
      [param]
    );
    const item = rows[0];
    if (!item) {
      return reply.code(404).send({ error: 'News item not found' });
    }
    return {
      store: {
        baseUrl: config.baseUrl,
        name: config.storeName,
        iconUrl: config.storeIconUrl,
        altstoreUrl: `${config.baseUrl}/altstore/index.json`,
      },
      news: item,
    };
  });
}
