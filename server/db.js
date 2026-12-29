import { attachDatabasePool } from '@vercel/functions';
import pg from 'pg';
import { config } from './config.js';

// The free plan allows 20 connections in total. Online, several copies of the app
// can run at once, so each one takes fewer.
const MAX_CONNECTIONS = config.isProduction ? 3 : 5;

// Keep DATE as "YYYY-MM-DD". The default turns it into a JavaScript Date,
// which can move it to the wrong day in another timezone.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

// BIGINT arrives as text by default. Our cents and ids fit safely in a Number.
pg.types.setTypeParser(pg.types.builtins.INT8, (value) => {
  const number = Number(value);
  if (!Number.isSafeInteger(number)) throw new Error('Database number is too large');
  return number;
});

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ssl: { ca: config.caCertificate, rejectUnauthorized: true },
  max: MAX_CONNECTIONS,
  connectionTimeoutMillis: 10_000,
  // Opening a connection takes seconds when the database is far away, so keep them.
  // Vercel pauses copies that are not in use, so there they must be given back soon.
  idleTimeoutMillis: config.isOnVercel ? 5_000 : 10 * 60_000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 30_000,
  query_timeout: 20_000, // a connection that has silently died must not hang the app
});

// Without this, a dropped idle connection would crash the app.
pool.on('error', (error) => console.error('Database connection lost:', error.message));

// Lets Vercel close unused connections before it pauses this copy.
if (config.isOnVercel) attachDatabasePool(pool);

/** Opens connections before the first visitor needs them. */
export function warmUp() {
  const hello = () => pool.query('SELECT 1');
  Promise.all([hello(), hello(), hello(), hello()]).catch((error) => {
    console.error('Could not reach the database:', error.message || error.code);
  });
}

/** Runs work inside a transaction: everything is saved, or nothing is. */
export async function withTransaction(work) {
  const client = await pool.connect();
  let failure;
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    failure = error;
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release(failure);
  }
}
