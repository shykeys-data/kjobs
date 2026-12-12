import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'kysely';
import type { Database } from './client.js';

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

/** Splits a .sql file into statements. Migrations use no procedures or triggers, so ';' at line end is safe. */
export function splitStatements(text: string): string[] {
  return text
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(/;\s*(?:\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Applies numbered .sql files in order, once each. Returns the names applied this time. */
export async function runMigrations(db: Database, dir = MIGRATIONS_DIR, log: (msg: string) => void = console.log): Promise<string[]> {
  await sql`CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(190) NOT NULL PRIMARY KEY,
    applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`.execute(db);
  const done = new Set((await db.selectFrom('schema_migrations').select('name').execute()).map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => /^\d{3}_[a-z0-9_]+\.sql$/.test(f)).sort();
  const applied: string[] = [];
  for (const file of files) {
    if (done.has(file)) continue;
    const statements = splitStatements(await readFile(join(dir, file), 'utf8'));
    // MySQL commits DDL on its own, so a failed migration stops here and is fixed forward with a new file.
    for (const s of statements) await sql.raw(s).execute(db);
    await db.insertInto('schema_migrations').values({ name: file }).execute();
    log(`migrated ${file} (${statements.length} statements)`);
    applied.push(file);
  }
  return applied;
}
