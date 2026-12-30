import path from 'node:path';
import fs from 'node:fs/promises';
import fastifyCookie from '@fastify/cookie';
import fastifyMultipart from '@fastify/multipart';
import fastifyRateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify from 'fastify';
import { env, loadStoreConfig, watchStoreConfig } from './config.js';
import { closePool } from './db/index.js';
import { runMigrations } from './db/migrate.js';
import { seedAdminUser } from './db/seed.js';
import { adminRoutes } from './routes/admin.js';
import { authRoutes } from './routes/auth.js';
import { publicRoutes } from './routes/public.js';
import { releaseRoutes } from './routes/releases.js';
import { ensureAltstoreDirs, rebuildAltstoreIndex } from './services/altstore.js';
import { ensureFdroidDirs, syncFdroidMetadata } from './services/fdroid.js';
import { ensureLinuxDirs, writeFlatpakMetadataFiles } from './services/linuxBuilds.js';
import { initScheduler } from './services/scheduler.js';
import { syncScoopBucket } from './services/scoop.js';

const FDROID_NO_CACHE_FILES = new Set(['index-v1.jar', 'index-v2.json', 'entry.jar']);

async function main() {
  await runMigrations();
  await seedAdminUser();

  const config = loadStoreConfig();
  await ensureAltstoreDirs();
  await ensureFdroidDirs();
  await ensureLinuxDirs();
  await rebuildAltstoreIndex();
  await syncFdroidMetadata(config);
  await syncScoopBucket();
  await writeFlatpakMetadataFiles();
  await initScheduler();

  const watcher = watchStoreConfig(async (updatedConfig) => {
    console.log('[config] Detected change in apps.config.yaml, syncing outputs...');
    await rebuildAltstoreIndex();
    await syncFdroidMetadata(updatedConfig);
    await writeFlatpakMetadataFiles();
  });

  const fastify = Fastify({
    logger: true,
    trustProxy: true,
  });

  await fastify.register(fastifyCookie, {
    secret: env.cookieSecret,
  });

  await fastify.register(fastifyRateLimit, {
    global: false,
  });

  await fastify.register(fastifyMultipart, {
    limits: {
      fileSize: 2 * 1024 * 1024 * 1024, // 2 GB max artifact size
      files: 1,
    },
  });

  // Serve AltStore files (/altstore/index.json and /altstore/ipa/...)
  await fastify.register(fastifyStatic, {
    root: env.altstoreDir,
    prefix: '/altstore/',
    decorateReply: false,
    setHeaders: (reply, filePath) => {
      if (path.basename(filePath) === 'index.json') {
        reply.header('Cache-Control', 'no-cache');
      }
    },
  });

  // Serve F-Droid repo (/fdroid/repo/...) - keystore stays outside /repo/
  await fastify.register(fastifyStatic, {
    root: path.join(env.fdroidDir, 'repo'),
    prefix: '/fdroid/repo/',
    decorateReply: false,
    list: true,
    setHeaders: (reply, filePath) => {
      const base = path.basename(filePath);
      if (FDROID_NO_CACHE_FILES.has(base)) {
        reply.header('Cache-Control', 'no-cache');
      }
      if (base.endsWith('.apk')) {
        reply.header('Content-Type', 'application/vnd.android.package-archive');
      }
    },
  });

  // Serve the generated Flatpak OSTree repository (/flatpak/repo/...)
  await fastify.register(fastifyStatic, {
    root: path.join(env.flatpakDir, 'repo'),
    prefix: '/flatpak/repo/',
    decorateReply: false,
    setHeaders: (reply) => {
      reply.header('Cache-Control', 'no-cache');
    },
  });

  // Serve uploaded icons & screenshots (/uploads/...)
  const uploadsDir = path.join(env.dataDir, 'public', 'uploads');
  await fs.mkdir(uploadsDir, { recursive: true });
  await fastify.register(fastifyStatic, {
    root: uploadsDir,
    prefix: '/uploads/',
    decorateReply: false,
    setHeaders: (reply) => {
      reply.header('Content-Security-Policy', 'sandbox');
      reply.header('X-Content-Type-Options', 'nosniff');
    },
  });

  fastify.addHook('onSend', async (_request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('X-Frame-Options', 'DENY');
    reply.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    return payload;
  });

  // Serve frontend static assets
  await fastify.register(fastifyStatic, {
    root: path.resolve(process.cwd(), 'public'),
    prefix: '/',
    decorateReply: true,
  });

  fastify.get('/admin', async (_request, reply) => {
    return reply.sendFile('index.html');
  });

  fastify.get('/admin/*', async (_request, reply) => {
    return reply.sendFile('index.html');
  });

  fastify.get('/docs', async (_request, reply) => {
    return reply.sendFile('index.html');
  });

  fastify.get('/apps/:slug', async (_request, reply) => {
    return reply.sendFile('index.html');
  });

  fastify.get('/news/:identifier', async (_request, reply) => {
    return reply.sendFile('index.html');
  });

  await fastify.register(publicRoutes);
  await fastify.register(authRoutes);
  await fastify.register(adminRoutes);
  await fastify.register(releaseRoutes);

  const shutdown = async () => {
    watcher.close();
    await fastify.close();
    await closePool();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await fastify.listen({ port: env.port, host: env.host });
}

main().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
