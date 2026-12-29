import { pool } from '../db.js';

export async function createSession(tokenHash, userId, days) {
  await pool.query('DELETE FROM sessions WHERE expires_at <= now()');
  await pool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at)
     VALUES ($1, $2, now() + make_interval(days => $3::int))`,
    [tokenHash, userId, days],
  );
}

export async function sessionUser(tokenHash) {
  const { rows } = await pool.query(
    'SELECT user_id AS id FROM sessions WHERE token_hash = $1 AND expires_at > now()',
    [tokenHash],
  );
  return rows[0]?.id;
}

export async function deleteSession(tokenHash) {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}
