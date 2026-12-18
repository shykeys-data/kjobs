import { createDb } from '@kjobs/db';
import { createMailer, inviteStaff, loadConfig } from '@kjobs/core';
import { loadEnvFile } from './env.js';

/**
 * Owner tasks run on the server by deploy/release.sh.
 *   node apps/server/dist/cli.js invite-staff you@example.com
 */
loadEnvFile();
const [cmd, arg] = process.argv.slice(2);
const config = loadConfig();
const db = createDb({ url: config.DATABASE_URL, connectionLimit: 1 });
try {
  if (cmd === 'invite-staff' && arg) {
    const mailer = createMailer(config, () => {});
    await inviteStaff(db, mailer, config.PUBLIC_URL, config.ADMIN_PATH, arg);
    console.log('staff invite sent');
  } else {
    console.error('usage: cli.js invite-staff <email>');
    process.exitCode = 2;
  }
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
