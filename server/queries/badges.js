import { pool } from '../db.js';

export async function listBadges(userId) {
  const { rows } = await pool.query(
    'SELECT badge_type AS type, earned_on AS "earnedOn" FROM badges WHERE user_id = $1',
    [userId],
  );
  return rows;
}

/** Saves badges and returns only the ones that are new. Badges are never taken away. */
export async function saveBadges(userId, types, today) {
  const { rows } = await pool.query(
    `INSERT INTO badges (user_id, badge_type, earned_on)
     SELECT $1, type, $3 FROM unnest($2::text[]) AS type
     ON CONFLICT DO NOTHING RETURNING badge_type AS type`,
    [userId, types, today],
  );
  return rows.map((row) => row.type);
}
