import { createDb } from '@kjobs/db';
import { writeFileSync } from 'node:fs';
import { LogMailer, SmtpMailer, inviteStaff, loadConfig } from '@kjobs/core';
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
    // The owner typed this address themselves, so the invite is sent on staging too when a mail server is set.
    // With no mail server, the link goes to a private file the owner opens in File Manager.
    const linkFile = process.argv[process.argv.indexOf('--link-file') + 1];
    if (config.SMTP_URL) {
      await inviteStaff(db, new SmtpMailer(config.SMTP_URL, config.MAIL_FROM), config.PUBLIC_URL, config.ADMIN_PATH, arg);
      console.log('staff invite emailed');
    } else if (process.argv.includes('--link-file') && linkFile) {
      const capture = new LogMailer(() => {});
      await inviteStaff(db, capture, config.PUBLIC_URL, config.ADMIN_PATH, arg);
      const link = /https?:\/\/\S+#setup=\S+/.exec(capture.sent[0]?.text ?? '')?.[0];
      if (!link) throw new Error('No setup link was made.');
      writeFileSync(linkFile, `${link}\n\nOpen this link within 24 hours. It works once. Delete this file afterwards.\n`, { mode: 0o600 });
      console.log('staff invite link saved to file (no mail server set)');
    } else {
      throw new Error('No mail server is set (SMTP_URL) and no --link-file was given.');
    }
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
