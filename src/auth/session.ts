import crypto from 'node:crypto';
import { FastifyReply, FastifyRequest } from 'fastify';
import { pool } from '../db/index.js';

export const SESSION_COOKIE_NAME = 'storefront_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface AdminSessionUser {
  id: number;
  username: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    adminUser?: AdminSessionUser;
  }
}

export async function createSession(userId: number): Promise<{ token: string; expiresAt: Date }> {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await pool.query(
    'INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)',
    [token, userId, expiresAt]
  );

  return { token, expiresAt };
}

export async function validateSession(token: string): Promise<AdminSessionUser | null> {
  if (!token) return null;

  const result = await pool.query<{ id: number; username: string }>(
    `SELECT u.id, u.username
     FROM sessions s
     JOIN admin_users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > NOW()`,
    [token]
  );

  if (result.rowCount === 0) {
    return null;
  }

  return result.rows[0];
}

export async function deleteSession(token: string): Promise<void> {
  if (!token) return;
  await pool.query('DELETE FROM sessions WHERE id = $1', [token]);
}

export async function requireAdminSession(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const rawCookie = request.cookies[SESSION_COOKIE_NAME];
  if (!rawCookie) {
    return reply.code(401).send({ error: 'Authentication required' });
  }

  const unsigned = request.unsignCookie(rawCookie);
  if (!unsigned.valid || !unsigned.value) {
    return reply.code(401).send({ error: 'Invalid session cookie' });
  }

  const user = await validateSession(unsigned.value);
  if (!user) {
    return reply.code(401).send({ error: 'Session expired or invalid' });
  }

  request.adminUser = user;
}
