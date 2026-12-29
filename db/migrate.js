// Runs each new file in db/migrations once, in name order.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { rootDir } from '../server/config.js';
import { pool, withTransaction } from '../server/db.js';

const folder = path.join(rootDir, 'db', 'migrations');

try {
  const files = (await readdir(folder)).filter((name) => name.endsWith('.sql')).sort();

  const applied = await withTransaction(async (client) => {
    // Stops two copies of this script from running at the same time.
    await client.query('SELECT pg_advisory_xact_lock(724001)');
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`);
    const { rows } = await client.query('SELECT name FROM schema_migrations');
    const done = new Set(rows.map((row) => row.name));
    const pending = files.filter((name) => !done.has(name));

    for (const name of pending) {
      await client.query(await readFile(path.join(folder, name), 'utf8'));
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
    }
    return pending;
  });

  console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Database is already up to date.');
} catch (error) {
  console.error('Migration failed, nothing was changed:', error.message || error.code);
  process.exitCode = 1;
} finally {
  await pool.end();
}
