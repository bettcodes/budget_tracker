// Every query takes userId and filters by it, so users only reach their own data.
import { pool } from '../db.js';

const COLUMNS = 'id, amount_cents AS "amountCents", category, note, spent_on AS "date"';

export async function listDay(userId, date) {
  const { rows } = await pool.query(
    `SELECT ${COLUMNS} FROM transactions
     WHERE user_id = $1 AND spent_on = $2 ORDER BY id DESC`,
    [userId, date],
  );
  return rows;
}

/** Saves a spend and removes any "No spend" mark on the same day. */
export async function createTransaction(userId, { amountCents, category, note, spentOn }) {
  const { rows } = await pool.query(
    `WITH unmarked AS (
       DELETE FROM no_spend_days WHERE user_id = $1::bigint AND day = $5::date
     )
     INSERT INTO transactions (user_id, amount_cents, category, note, spent_on)
     VALUES ($1::bigint, $2, $3, $4, $5::date)
     RETURNING ${COLUMNS}`,
    [userId, amountCents, category, note, spentOn],
  );
  return rows[0];
}

/** Returns the changed spend, or undefined if this user has no such spend. */
export async function updateTransaction(userId, id, { amountCents, category, note, spentOn }) {
  const { rows } = await pool.query(
    `WITH changed AS (
       UPDATE transactions
       SET amount_cents = $3, category = $4, note = $5, spent_on = $6, updated_at = now()
       WHERE user_id = $1 AND id = $2
       RETURNING *
     ), unmarked AS (
       DELETE FROM no_spend_days USING changed
       WHERE no_spend_days.user_id = changed.user_id AND no_spend_days.day = changed.spent_on
     )
     SELECT ${COLUMNS} FROM changed`,
    [userId, id, amountCents, category, note, spentOn],
  );
  return rows[0];
}

export async function deleteTransaction(userId, id) {
  const result = await pool.query(
    'DELETE FROM transactions WHERE user_id = $1 AND id = $2',
    [userId, id],
  );
  return result.rowCount > 0;
}

/** The most common spends since a date, for one-tap repeats. */
export async function listRepeats(userId, since) {
  const { rows } = await pool.query(
    `SELECT amount_cents AS "amountCents", category, note
     FROM transactions
     WHERE user_id = $1 AND spent_on >= $2
     GROUP BY amount_cents, category, note
     ORDER BY count(*) DESC, max(spent_on) DESC, max(id) DESC
     LIMIT 6`,
    [userId, since],
  );
  return rows;
}

/** Total spent on each day, as a Map from date to cents. */
export async function dailyTotals(userId) {
  const { rows } = await pool.query(
    `SELECT spent_on AS date, sum(amount_cents)::bigint AS cents
     FROM transactions WHERE user_id = $1 GROUP BY spent_on`,
    [userId],
  );
  return new Map(rows.map(({ date, cents }) => [date, cents]));
}

/** Totals by category for a range, next to the range it is compared with. */
export async function categoryTotals(userId, range, compared) {
  const { rows } = await pool.query(
    `SELECT category,
       coalesce(sum(amount_cents) FILTER (WHERE spent_on BETWEEN $2 AND $3), 0)::bigint AS cents,
       coalesce(sum(amount_cents) FILTER (WHERE spent_on BETWEEN $4 AND $5), 0)::bigint AS "previousCents"
     FROM transactions
     WHERE user_id = $1 AND (spent_on BETWEEN $2 AND $3 OR spent_on BETWEEN $4 AND $5)
     GROUP BY category`,
    [userId, range.start, range.end, compared.start, compared.end],
  );
  return rows;
}
