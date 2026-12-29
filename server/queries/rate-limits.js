import { pool } from '../db.js';
import { hashToken } from '../logic/passwords.js';

/** Allows `max` tries per key in each window. The name keeps limits apart. */
export function rateLimiter(name, max, windowMinutes) {
  const hash = (key) => hashToken(`${name} ${key}`);

  return {
    /** Counts a try. Returns false if the key has had too many. */
    async allow(key) {
      const { rows } = await pool.query(
        `INSERT INTO rate_limits AS r (key_hash, tries, ends_at)
         VALUES ($1, 1, now() + make_interval(mins => $2::int))
         ON CONFLICT (key_hash) DO UPDATE SET
           tries = CASE WHEN r.ends_at <= now() THEN 1 ELSE r.tries + 1 END,
           ends_at = CASE WHEN r.ends_at <= now() THEN EXCLUDED.ends_at ELSE r.ends_at END
         RETURNING tries`,
        [hash(key), windowMinutes],
      );
      return rows[0].tries <= max;
    },
    /** Takes a try back, for example after a correct password. */
    async refund(key) {
      await pool.query('UPDATE rate_limits SET tries = tries - 1 WHERE key_hash = $1', [hash(key)]);
    },
  };
}

export async function deleteOldLimits() {
  await pool.query('DELETE FROM rate_limits WHERE ends_at <= now()');
}
