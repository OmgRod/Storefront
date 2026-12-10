import argon2 from 'argon2';
import { FastifyInstance } from 'fastify';
import { pool } from '../db/index.js';
import { env } from '../config.js';
import { AdminUserRecord } from '../types.js';
import {
  createSession,
  deleteSession,
  requireAdminSession,
  SESSION_COOKIE_NAME,
} from '../auth/session.js';

export async function authRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.post<{ Body: { username?: string; password?: string } }>(
    '/api/auth/login',
    {
      config: {
        rateLimit: {
          max: 3,
          timeWindow: '15 minutes',
          keyGenerator: (request) => {
            const body = request.body as { username?: string } | undefined;
            return `${request.ip}-${body?.username || 'anonymous'}`;
          },
        },
      },
    },
    async (request, reply) => {
      const { username, password } = request.body ?? {};
      if (!username || !password) {
        return reply.code(400).send({ error: 'Username and password are required' });
      }

      const result = await pool.query<AdminUserRecord>(
        'SELECT id, username, password_hash, created_at FROM admin_users WHERE username = $1',
        [username]
      );

      if (result.rowCount === 0) {
        return reply.code(401).send({ error: 'Invalid username or password' });
      }

      const user = result.rows[0];
      const valid = await argon2.verify(user.password_hash, password);
      if (!valid) {
        return reply.code(401).send({ error: 'Invalid username or password' });
      }

      const { token, expiresAt } = await createSession(user.id);

      reply.setCookie(SESSION_COOKIE_NAME, token, {
        httpOnly: true,
        secure: env.cookieSecure,
        sameSite: 'lax',
        path: '/',
        signed: true,
        expires: expiresAt,
      });

      return reply.send({ user: { id: user.id, username: user.username } });
    }
  );

  fastify.post('/api/auth/logout', async (request, reply) => {
    const rawCookie = request.cookies[SESSION_COOKIE_NAME];
    if (rawCookie) {
      const unsigned = request.unsignCookie(rawCookie);
      if (unsigned.valid && unsigned.value) {
        await deleteSession(unsigned.value);
      }
    }

    reply.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
    return reply.send({ ok: true });
  });

  fastify.get('/api/auth/me', { preHandler: requireAdminSession }, async (request) => {
    return { user: request.adminUser };
  });
}
