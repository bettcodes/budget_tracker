import { pool, withTransaction } from '../db.js';

export async function getName(userId) {
  const { rows } = await pool.query('SELECT name FROM users WHERE id = $1', [userId]);
  return rows[0].name;
}

export async function getUser(userId) {
  const { rows } = await pool.query(
    'SELECT name, email, password_hash AS "passwordHash" FROM users WHERE id = $1',
    [userId],
  );
  return rows[0];
}

export async function findByEmail(email) {
  const { rows } = await pool.query(
    'SELECT id, password_hash AS "passwordHash" FROM users WHERE email = $1',
    [email],
  );
  return rows[0];
}

/** Returns the new user's id, or undefined if the email already has an account. */
export async function createUser({ name, email }, passwordHash) {
  const { rows } = await pool.query(
    `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
     ON CONFLICT (email) DO NOTHING RETURNING id`,
    [name, email, passwordHash],
  );
  return rows[0]?.id;
}

/** The database removes everything that belongs to the user at the same time. */
export async function deleteUser(userId) {
  await pool.query('DELETE FROM users WHERE id = $1', [userId]);
}

// ---------- Password resets ----------

export async function saveReset(userId, tokenHash) {
  await pool.query(
    `INSERT INTO password_resets (user_id, token_hash, expires_at)
     VALUES ($1, $2, now() + interval '1 hour')
     ON CONFLICT (user_id) DO UPDATE
       SET token_hash = EXCLUDED.token_hash, expires_at = EXCLUDED.expires_at`,
    [userId, tokenHash],
  );
}

/** Uses up a reset link and logs the user out everywhere. Returns false if the link is no good. */
export async function resetPassword(tokenHash, passwordHash) {
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      'DELETE FROM password_resets WHERE token_hash = $1 AND expires_at > now() RETURNING user_id',
      [tokenHash],
    );
    if (!rows.length) return false;
    const userId = rows[0].user_id;
    await client.query('UPDATE users SET password_hash = $2 WHERE id = $1', [userId, passwordHash]);
    await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
    return true;
  });
}
