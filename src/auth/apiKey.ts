import crypto from 'node:crypto';
import { FastifyReply, FastifyRequest } from 'fastify';
import { pool } from '../db/index.js';
import { ApiKeyRecord } from '../types.js';

declare module 'fastify' {
  interface FastifyRequest {
    apiKey?: ApiKeyRecord;
  }
}

export function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

export function generateApiKey(): { rawKey: string; keyPrefix: string; keyHash: string } {
  const randomPart = crypto.randomBytes(24).toString('hex');
  const rawKey = `sf_live_${randomPart}`;
  const keyPrefix = rawKey.slice(0, 16);
  const keyHash = hashApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

export async function authenticateApiKey(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return reply.code(401).send({ error: 'Missing or invalid Authorization header' });
  }

  const rawKey = authHeader.slice('Bearer '.length).trim();
  if (!rawKey) {
    return reply.code(401).send({ error: 'Empty API key' });
  }

  const keyHash = hashApiKey(rawKey);
  const result = await pool.query<ApiKeyRecord>(
    `SELECT id, name, key_prefix, key_hash, allowed_app_slugs, allowed_platforms,
            last_used_at, revoked_at, created_at
     FROM api_keys
     WHERE key_hash = $1 AND revoked_at IS NULL`,
    [keyHash]
  );

  if (result.rowCount === 0) {
    return reply.code(401).send({ error: 'Invalid or revoked API key' });
  }

  const apiKey = result.rows[0];
  request.apiKey = apiKey;

  // Update last_used_at asynchronously without blocking the request
  pool.query('UPDATE api_keys SET last_used_at = NOW() WHERE id = $1', [apiKey.id]).catch((err) => {
    console.error('[auth] Failed to update api_keys.last_used_at:', err);
  });
}
