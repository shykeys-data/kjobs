import { createDb } from '@kjobs/db';
import { loadEnvFile } from './env.js';
import { createMailer, loadConfig, runWorker } from '@kjobs/core';

/** Run by cron every 5 minutes. Exits when done; GET_LOCK stops overlaps. */
function log(msg: string, meta: Record<string, unknown> = {}): void {
  process.stdout.write(JSON.stringify({ t: new Date().toISOString(), msg, ...meta }) + '\n');
}

loadEnvFile();
const config = loadConfig();
const db = createDb({ url: config.DATABASE_URL, connectionLimit: 2 });
try {
  const r = await runWorker({ db, config, mailer: createMailer(config, (m) => log('mail', { m })), log: (m) => log(m) });
  log('worker.done', r);
} catch (err) {
  log('worker.failed', { err: err instanceof Error ? err.message : String(err) });
  process.exitCode = 1;
} finally {
  await db.destroy();
}
