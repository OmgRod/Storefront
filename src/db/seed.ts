import argon2 from 'argon2';
import { pool } from './index.js';
import { env } from '../config.js';

export async function seedAdminUser(): Promise<void> {
  const existing = await pool.query<{ count: string }>('SELECT COUNT(*)::text AS count FROM admin_users');
  const count = Number(existing.rows[0]?.count ?? '0');

  if (count > 0) {
    return;
  }

  const passwordHash = await argon2.hash(env.adminPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });

  await pool.query(
    'INSERT INTO admin_users (username, password_hash) VALUES ($1, $2)',
    [env.adminUsername, passwordHash]
  );

  console.log(`[db] Seeded initial admin user: ${env.adminUsername}`);
}
