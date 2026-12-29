import { pool, withTransaction } from '../db.js';

/** All of a user's budgets, past, current and upcoming, oldest first. */
export async function listBudgets(userId) {
  const { rows } = await pool.query(
    `SELECT period, amount_cents AS "amountCents",
            start_date AS "startDate", end_date AS "endDate"
     FROM budgets WHERE user_id = $1 ORDER BY start_date`,
    [userId],
  );
  return rows;
}

/** Makes this the budget from its start date onward. Earlier budgets are kept as history. */
export async function saveBudget(userId, { period, amountCents, startDate }) {
  await withTransaction(async (client) => {
    // Lock the user, so two saves at once cannot leave overlapping budgets.
    await client.query('SELECT 1 FROM users WHERE id = $1 FOR UPDATE', [userId]);
    await client.query('DELETE FROM budgets WHERE user_id = $1 AND start_date >= $2', [userId, startDate]);
    await client.query(
      `UPDATE budgets SET end_date = $2::date - 1
       WHERE user_id = $1 AND (end_date IS NULL OR end_date >= $2::date)`,
      [userId, startDate],
    );
    await client.query(
      'INSERT INTO budgets (user_id, period, amount_cents, start_date) VALUES ($1, $2, $3, $4)',
      [userId, period, amountCents, startDate],
    );
  });
}
