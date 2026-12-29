// Every query filters by userId, so users only reach their own goals.
import { pool } from '../db.js';

export async function listGoals(userId) {
  const { rows } = await pool.query(
    `SELECT goals.id, name, target_cents AS "targetCents", start_date AS "startDate", deadline,
            coalesce(sum(goal_deposits.amount_cents), 0)::bigint AS "savedCents"
     FROM goals LEFT JOIN goal_deposits
       ON goal_deposits.goal_id = goals.id AND goal_deposits.user_id = goals.user_id
     WHERE goals.user_id = $1
     GROUP BY goals.id ORDER BY deadline, goals.id`,
    [userId],
  );
  return rows;
}

export async function listDeposits(userId) {
  const { rows } = await pool.query(
    `SELECT id, goal_id AS "goalId", amount_cents AS "amountCents", deposited_on AS "date"
     FROM goal_deposits WHERE user_id = $1 ORDER BY deposited_on DESC, id DESC`,
    [userId],
  );
  return rows;
}

/** Returns undefined if this user has no such goal. */
export async function getDeadline(userId, id) {
  const { rows } = await pool.query(
    'SELECT deadline FROM goals WHERE user_id = $1 AND id = $2',
    [userId, id],
  );
  return rows[0]?.deadline;
}

export async function createGoal(userId, { name, targetCents, deadline }, today) {
  await pool.query(
    `INSERT INTO goals (user_id, name, target_cents, start_date, deadline)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, name, targetCents, today, deadline],
  );
}

export async function updateGoal(userId, id, { name, targetCents, deadline }) {
  const { rowCount } = await pool.query(
    `UPDATE goals SET name = $3, target_cents = $4, deadline = $5
     WHERE user_id = $1 AND id = $2`,
    [userId, id, name, targetCents, deadline],
  );
  return rowCount > 0;
}

/** Also deletes the goal's deposits. */
export async function deleteGoal(userId, id) {
  const { rowCount } = await pool.query(
    'DELETE FROM goals WHERE user_id = $1 AND id = $2',
    [userId, id],
  );
  return rowCount > 0;
}

/** Returns the new deposit's id, or undefined if the goal is not this user's. */
export async function createDeposit(userId, goalId, { amountCents, date }) {
  const { rows } = await pool.query(
    `INSERT INTO goal_deposits (goal_id, user_id, amount_cents, deposited_on)
     SELECT id, user_id, $3, $4 FROM goals WHERE user_id = $1 AND id = $2
     RETURNING id`,
    [userId, goalId, amountCents, date],
  );
  return rows[0]?.id;
}

export async function deleteDeposit(userId, goalId, id) {
  const { rowCount } = await pool.query(
    'DELETE FROM goal_deposits WHERE user_id = $1 AND goal_id = $2 AND id = $3',
    [userId, goalId, id],
  );
  return rowCount > 0;
}

/** Total put into savings between two dates, both included. */
export async function savedBetween(userId, start, end) {
  const { rows } = await pool.query(
    `SELECT coalesce(sum(amount_cents), 0)::bigint AS cents
     FROM goal_deposits WHERE user_id = $1 AND deposited_on BETWEEN $2 AND $3`,
    [userId, start, end],
  );
  return rows[0].cents;
}
