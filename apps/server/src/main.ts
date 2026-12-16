import { createDb } from '@kjobs/db';
import { loadEnvFile } from './env.js';
import { createMailer, loadConfig } from '@kjobs/core';
import { createApp } from './app.js';
import { mountWeb } from './web.js';

/** JSON lines to stdout; LiteSpeed's Node logs pick them up. Never log tokens or emails. */
function log(msg: string, meta: Record<string, unknown> = {}): void {
  process.stdout.write(JSON.stringify({ t: new Date().toISOString(), msg, ...meta }) + '\n');
}

loadEnvFile();
const config = loadConfig();
const db = createDb({ url: config.DATABASE_URL, connectionLimit: config.DB_CONNECTIONS });
const mailer = createMailer(config, (m) => log('mail', { m }));
const app = await createApp({ db, config, mailer, log });
await mountWeb(app, { db, config, mailer });
await app.listen(config.PORT);
log('server.started', { port: config.PORT, env: config.APP_ENV });

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.once(sig, async () => {
    log('server.stopping', { sig });
    await app.close();
    await db.destroy();
    process.exit(0);
  });
}
