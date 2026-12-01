// Creates or upgrades the database: base schema, seed data (first run only), migrations, then CSV reference data.
// Safe to run again. Usage: npm run db:setup
import '../../services/api-gateway/src/load-env';

import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { dbPool } from '@medcompare/persistence-service';

import { loadReferenceData } from './reference-data';

const root = path.resolve(__dirname, '../..');
const sql = (file: string) => readFileSync(path.join(root, file), 'utf8');

async function run(): Promise<void> {
  await dbPool.query(sql('db/postgres/schema.sql'));
  const empty = Number((await dbPool.query('SELECT COUNT(*) AS n FROM medicines')).rows[0].n) === 0;
  if (empty) {
    await dbPool.query(sql('db/postgres/seeds.sql'));
    console.log('seed data loaded');
  }

  const migrations = readdirSync(path.join(root, 'db/postgres/migrations')).filter((f) => f.endsWith('.sql')).sort();
  for (const file of migrations) {
    await dbPool.query(sql(`db/postgres/migrations/${file}`));
    console.log(`migration applied: ${file}`);
  }
  await dbPool.query(sql('db/timescaledb/hypertables.sql'));

  const counts = await loadReferenceData(root);
  console.log('reference data:', JSON.stringify(counts));
}

run()
  .then(() => console.log('database is ready'))
  .catch((error) => {
    console.error('database setup failed:', error.message);
    process.exitCode = 1;
  })
  .finally(() => dbPool.end());
