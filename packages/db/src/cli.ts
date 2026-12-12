/**
 * Usage: node packages/db/dist/cli.js migrate|seed
 * Reads DATABASE_URL from the environment, or from .env at the repo root.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createDb } from './client.js';
import { runMigrations } from './migrate.js';
import { seedReferenceData } from './seed.js';

const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (!process.env.DATABASE_URL && existsSync(envFile)) process.loadEnvFile(envFile);
const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set.');
  process.exit(2);
}

const cmd = process.argv[2];
const db = createDb({ url, connectionLimit: 1 });
try {
  if (cmd === 'migrate') {
    const applied = await runMigrations(db);
    console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'Schema is up to date.');
  } else if (cmd === 'seed') {
    await seedReferenceData(db);
    console.log('Reference data seeded.');
  } else {
    console.error('Usage: cli.js migrate|seed');
    process.exitCode = 2;
  }
} finally {
  await db.destroy();
}
