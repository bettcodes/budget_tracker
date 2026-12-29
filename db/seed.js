// Creates a test user with sample data. Running it again resets that user only.
import { config } from '../server/config.js';
import { pool, withTransaction } from '../server/db.js';
import { addDays, todayInNairobi } from '../server/logic/dates.js';

const TEST_EMAIL = 'test@example.com';
const today = todayInNairobi();
const daysAgo = (days) => addDays(today, -days);
const ksh = (amount) => amount * 100;

// [days ago, KSh, category, note]. Three days ago is left for "No spend today".
const spends = [
  [0, 120, 'food', 'Lunch'],
  [0, 50, 'transport', 'Matatu'],
  [1, 99, 'data_airtime', 'Data bundle'],
  [1, 150, 'food', null],
  [2, 80, 'school', 'Printing notes'],
  [2, 13, 'mpesa_charges', null],
  [4, 300, 'fun', 'Movie night'],
  [5, 100, 'transport', 'Matatu'],
  [6, 450, 'food', 'Shopping'],
  [9, 4500, 'rent', null],
];

async function seed(client) {
  await client.query('DELETE FROM users WHERE email = $1', [TEST_EMAIL]);

  // "!" is not a real password hash, so nobody can log in as this user until
  // a password is chosen through "Forgot password?".
  const user = await client.query(
    'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) RETURNING id',
    ['Test Student', TEST_EMAIL, '!'],
  );
  const userId = user.rows[0].id;

  await client.query(
    `INSERT INTO budgets (user_id, period, amount_cents, start_date)
     VALUES ($1, 'monthly', $2, $3)`,
    [userId, ksh(15000), daysAgo(10)],
  );

  for (const [days, amount, category, note] of spends) {
    await client.query(
      `INSERT INTO transactions (user_id, amount_cents, category, note, spent_on)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, ksh(amount), category, note, daysAgo(days)],
    );
  }

  await client.query('INSERT INTO no_spend_days (user_id, day) VALUES ($1, $2)', [userId, daysAgo(3)]);

  const goal = await client.query(
    `INSERT INTO goals (user_id, name, target_cents, start_date, deadline)
     VALUES ($1, 'Laptop', $2, $3, $4) RETURNING id`,
    [userId, ksh(45000), daysAgo(10), addDays(today, 180)],
  );
  for (const [days, amount] of [[8, 2000], [1, 500]]) {
    await client.query(
      `INSERT INTO goal_deposits (goal_id, user_id, amount_cents, deposited_on)
       VALUES ($1, $2, $3, $4)`,
      [goal.rows[0].id, userId, ksh(amount), daysAgo(days)],
    );
  }
}

try {
  if (config.isProduction) throw new Error('test data is not allowed in production');
  await withTransaction(seed);
  console.log(`Test data ready for ${TEST_EMAIL}. To log in, use "Forgot password?" first.`);
} catch (error) {
  console.error('Could not add test data:', error.message || error.code);
  process.exitCode = 1;
} finally {
  await pool.end();
}
