import { pool } from '../db.js';

export async function isMarked(userId, day) {
  const { rowCount } = await pool.query(
    'SELECT 1 FROM no_spend_days WHERE user_id = $1 AND day = $2',
    [userId, day],
  );
  return rowCount > 0;
}

/** Marks a day. Returns false if the day already has spending. */
export async function markDay(userId, day) {
  const { rows } = await pool.query(
    `WITH spending AS (
       SELECT EXISTS (
         SELECT 1 FROM transactions WHERE user_id = $1::bigint AND spent_on = $2::date
       ) AS found
     ), marked AS (
       INSERT INTO no_spend_days (user_id, day)
       SELECT $1::bigint, $2::date FROM spending WHERE NOT found
       ON CONFLICT DO NOTHING
     )
     SELECT found FROM spending`,
    [userId, day],
  );
  return !rows[0].found;
}

export async function unmarkDay(userId, day) {
  await pool.query('DELETE FROM no_spend_days WHERE user_id = $1 AND day = $2', [userId, day]);
}

/** Every marked day, as a Set of dates. */
export async function listMarkedDays(userId) {
  const { rows } = await pool.query('SELECT day FROM no_spend_days WHERE user_id = $1', [userId]);
  return new Set(rows.map((row) => row.day));
}
