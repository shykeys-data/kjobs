import { countryByIso, type AlertCreate } from '@kjobs/shared';
import type { Alert, Database } from '@kjobs/db';
import { randomBytes } from 'node:crypto';
import { emailLayout, escapeHtml, type Mailer } from './email.js';
import { hubStats, searchJobs, type JobCard } from './jobs.js';
import { sql } from 'kysely';

const MAX_ALERTS_PER_EMAIL = 10;

function alertLinks(publicUrl: string, token: string) {
  return {
    confirm: `${publicUrl}/alerts/confirm?token=${token}`,
    unsubscribe: `${publicUrl}/alerts/unsubscribe?token=${token}`,
  };
}

function describe(a: Pick<Alert, 'q' | 'country_iso2' | 'workplace'>): string {
  const where = countryByIso(a.country_iso2)?.name ?? a.country_iso2;
  const what = a.q ? `"${a.q}" jobs` : 'new jobs';
  return a.workplace === 'onsite' ? `${what} in ${where}` : `remote ${what} open to ${where}`;
}

/** Creates an unconfirmed alert and emails the confirmation link. Nothing is sent until it is confirmed. */
export async function createAlert(db: Database, mailer: Mailer, publicUrl: string, input: AlertCreate): Promise<{ status: 'sent' | 'limit' }> {
  const count = await db.selectFrom('alerts').select((eb) => eb.fn.countAll<number>().as('n')).where('email', '=', input.email).where('unsubscribed_at', 'is', null).executeTakeFirst();
  if (Number(count?.n ?? 0) >= MAX_ALERTS_PER_EMAIL) return { status: 'limit' };
  const token = randomBytes(16).toString('hex');
  await db
    .insertInto('alerts')
    .values({ email: input.email, country_iso2: input.country, q: input.q, category_slug: input.category ?? null, workplace: input.workplace, frequency: input.frequency, token })
    .execute();
  const links = alertLinks(publicUrl, token);
  const label = describe({ q: input.q, country_iso2: input.country, workplace: input.workplace });
  await mailer.send({
    to: input.email,
    subject: 'Confirm your Korrect Jobs alert',
    text: `Tap this link to switch on your alert for ${label}:\n${links.confirm}\n\nIf you didn't ask for this, ignore this email and nothing will be sent.`,
    html: emailLayout(
      'Confirm your job alert',
      `<p style="line-height:1.6">Tap the button to switch on your alert for <strong>${escapeHtml(label)}</strong>.</p>
<p><a href="${links.confirm}" style="display:inline-block;background:#066BB8;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Switch on my alert</a></p>
<p style="line-height:1.6;color:#475569">If you didn't ask for this, ignore this email and nothing will be sent.</p>`,
    ),
  });
  return { status: 'sent' };
}

export async function confirmAlert(db: Database, token: string): Promise<Alert | null> {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const a = await db.selectFrom('alerts').selectAll().where('token', '=', token).executeTakeFirst();
  if (!a || a.unsubscribed_at) return null;
  if (!a.confirmed_at) await db.updateTable('alerts').set({ confirmed_at: new Date(), last_sent_at: new Date() }).where('id', '=', a.id).execute();
  return a;
}

export async function unsubscribeAlert(db: Database, token: string): Promise<boolean> {
  if (!/^[0-9a-f]{32}$/.test(token)) return false;
  const r = await db.updateTable('alerts').set({ unsubscribed_at: new Date() }).where('token', '=', token).where('unsubscribed_at', 'is', null).executeTakeFirst();
  return Number(r.numUpdatedRows ?? 0) > 0 || Boolean(await db.selectFrom('alerts').select('id').where('token', '=', token).executeTakeFirst());
}

function jobListHtml(publicUrl: string, jobs: JobCard[]): string {
  return jobs
    .map(
      (j) => `<div style="padding:12px 0;border-top:1px solid #E1E7EF">
<a href="${publicUrl}${j.path}" style="color:#042B52;font-weight:700;text-decoration:none">${escapeHtml(j.title)}</a>
<div style="color:#475569;font-size:14px">${escapeHtml(j.company.name)} · ${escapeHtml(j.badge.label)} · ${escapeHtml(j.salaryText)}</div></div>`,
    )
    .join('');
}

async function matchesFor(db: Database, a: Alert, since: Date, limit: number): Promise<JobCard[]> {
  const res = await searchJobs(
    db,
    { q: a.q, country: a.country_iso2, workplace: a.workplace, who: [], category: a.category_slug ?? undefined, type: [], salary: false, verified: false, sort: 'newest', limit },
    a.country_iso2,
  );
  return res.items.filter((j) => new Date(j.postedAt) > since);
}

async function sendDigest(db: Database, mailer: Mailer, publicUrl: string, a: Alert, jobs: JobCard[]): Promise<void> {
  const links = alertLinks(publicUrl, a.token);
  const label = describe(a);
  await mailer.send({
    to: a.email,
    subject: `${jobs.length} new job${jobs.length === 1 ? '' : 's'}: ${label}`,
    text: `${jobs.map((j) => `${j.title} at ${j.company.name}\n${publicUrl}${j.path}`).join('\n\n')}\n\nUnsubscribe: ${links.unsubscribe}`,
    html: emailLayout(`New jobs: ${label}`, jobListHtml(publicUrl, jobs), `<a href="${links.unsubscribe}" style="color:#475569">Unsubscribe from this alert</a>`),
    headers: { 'List-Unsubscribe': `<${links.unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  });
  await db.updateTable('alerts').set({ last_sent_at: new Date() }).where('id', '=', a.id).execute();
}

/** Sends daily (and on Mondays, weekly) digests to confirmed alerts with new matches. */
export async function sendDigests(db: Database, mailer: Mailer, publicUrl: string, now = new Date()): Promise<number> {
  const frequencies: ('daily' | 'weekly')[] = now.getUTCDay() === 1 ? ['daily', 'weekly'] : ['daily'];
  const minGap = (f: string) => (f === 'weekly' ? 6.5 : 0.8) * 86_400_000;
  const alerts = await db.selectFrom('alerts').selectAll().where('frequency', 'in', frequencies).where('confirmed_at', 'is not', null).where('unsubscribed_at', 'is', null).limit(2000).execute();
  let sent = 0;
  for (const a of alerts) {
    const since = a.last_sent_at ? new Date(a.last_sent_at) : new Date(now.getTime() - 86_400_000);
    if (now.getTime() - since.getTime() < minGap(a.frequency)) continue;
    const jobs = await matchesFor(db, a, since, 10);
    if (!jobs.length) continue;
    await sendDigest(db, mailer, publicUrl, a, jobs);
    sent++;
  }
  return sent;
}

/** Instant alerts for one job that just went live. At most one email per alert per hour. */
export async function sendInstantAlerts(db: Database, mailer: Mailer, publicUrl: string, job: JobCard): Promise<number> {
  const hourAgo = new Date(Date.now() - 3_600_000);
  const alerts = await db
    .selectFrom('alerts')
    .selectAll()
    .where('frequency', '=', 'instant')
    .where('confirmed_at', 'is not', null)
    .where('unsubscribed_at', 'is', null)
    .where((eb) => eb.or([eb('last_sent_at', 'is', null), eb('last_sent_at', '<', hourAgo)]))
    .limit(5000)
    .execute();
  let sent = 0;
  for (const a of alerts) {
    if (a.category_slug && a.category_slug !== job.categorySlug) continue;
    if (a.workplace === 'remote' && job.workplace !== 'REMOTE') continue;
    if (a.workplace === 'onsite' && job.workplace === 'REMOTE') continue;
    const open = job.eligibility === 'WORLDWIDE' || job.eligibility === 'AFRICA' || job.eligibility === 'EMEA' || job.countries.includes(a.country_iso2);
    if (!open) continue;
    if (a.q && !job.title.toLowerCase().includes(a.q.toLowerCase())) continue;
    await sendDigest(db, mailer, publicUrl, a, [job]);
    sent++;
  }
  return sent;
}

/**
 * The monthly jobs report: on the 1st, one email per confirmed subscriber (by address, even with
 * several alerts) with the month's figures for their country and the newest jobs open to them.
 * The owner can switch it off with the setting monthly_report_off. Each email names the alert it
 * belongs to and carries that alert's one-click unsubscribe.
 */
export async function sendMonthlyReport(db: Database, mailer: Mailer, publicUrl: string, now = new Date()): Promise<number> {
  if (now.getUTCDate() !== 1) return 0;
  const month = now.toISOString().slice(0, 7);
  const done = await db.selectFrom('settings').select('value').where('key', '=', 'monthly_report').executeTakeFirst();
  if (done && String(done.value).includes(month)) return 0;
  const off = await db.selectFrom('settings').select('value').where('key', '=', 'monthly_report_off').executeTakeFirst();
  await db
    .insertInto('settings')
    .values({ key: 'monthly_report', value: JSON.stringify(month) })
    .onDuplicateKeyUpdate({ value: JSON.stringify(month) })
    .execute();
  if (off && String(off.value) !== 'false') return 0;

  const since = new Date(now.getTime() - 30 * 86_400_000);
  const alerts = await db
    .selectFrom('alerts')
    .selectAll()
    .where('confirmed_at', 'is not', null)
    .where('unsubscribed_at', 'is', null)
    .orderBy('id', 'asc')
    .limit(20_000)
    .execute();
  const byEmail = new Map<string, (typeof alerts)[number]>();
  for (const a of alerts) if (!byEmail.has(a.email)) byEmail.set(a.email, a);

  const monthName = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(since);
  const statsCache = new Map<string, { live: number; added: number; top: string[] }>();
  let sent = 0;
  for (const a of byEmail.values()) {
    const country = countryByIso(a.country_iso2);
    if (!country) continue;
    let stats = statsCache.get(a.country_iso2);
    if (!stats) {
      const s = await hubStats(db, a.country_iso2);
      const added = await db
        .selectFrom('jobs')
        .select(sql<number>`COUNT(*)`.as('n'))
        .where('status', '=', 'live')
        .where('workplace', '=', 'REMOTE')
        .where('first_seen_at', '>=', since)
        .where((eb) => eb.or([eb('eligibility', 'in', ['WORLDWIDE', 'AFRICA', 'EMEA']), eb.exists(eb.selectFrom('job_countries as jc').select(sql`1`.as('one')).whereRef('jc.job_id', '=', 'jobs.id').where('jc.country_iso2', '=', a.country_iso2))]))
        .executeTakeFirst();
      stats = { live: s?.live ?? 0, added: Number(added?.n ?? 0), top: (s?.categories ?? []).filter((c) => c.slug !== 'other').slice(0, 3).map((c) => `${c.name} (${c.count})`) };
      statsCache.set(a.country_iso2, stats);
    }
    const jobs = await matchesFor(db, { ...a, category_slug: null, q: '', workplace: 'remote' }, since, 5);
    const links = alertLinks(publicUrl, a.token);
    const hub = `${publicUrl}/remote-jobs-${country.slug}`;
    const intro = `${stats.live.toLocaleString('en-US')} remote jobs are open to people in ${country.name} on Korrect Jobs today, and ${stats.added.toLocaleString('en-US')} were added in the last 30 days.`;
    const fields = stats.top.length ? `The biggest fields: ${stats.top.join(', ')}.` : '';
    await mailer.send({
      to: a.email,
      subject: `Your ${monthName} remote jobs report for ${country.name}`,
      text: `${intro}\n${fields}\n\nNewest jobs open to you:\n${jobs.map((j) => `${j.title} at ${j.company.name}\n${publicUrl}${j.path}`).join('\n\n')}\n\nAll remote jobs open to ${country.name}: ${hub}\nFull report: ${publicUrl}/remote-jobs-africa-report\n\nYou get this once a month because you have a Korrect Jobs alert. Unsubscribe: ${links.unsubscribe}`,
      html: emailLayout(
        `${monthName}: remote jobs open to ${country.name}`,
        `<p style="line-height:1.6">${intro} ${fields}</p>${jobs.length ? `<h2 style="font-size:17px;margin:20px 0 8px">Newest jobs open to you</h2>${jobListHtml(publicUrl, jobs)}` : ''}<p style="margin-top:20px"><a href="${hub}" style="display:inline-block;background:#066BB8;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">See all ${stats.live.toLocaleString('en-US')} jobs</a></p><p style="color:#475569">Want the full picture? <a href="${publicUrl}/remote-jobs-africa-report">Read the live report</a> for every African country.</p>`,
        `You get this once a month because you have a Korrect Jobs alert. <a href="${links.unsubscribe}" style="color:#475569">Unsubscribe</a>`,
      ),
      headers: { 'List-Unsubscribe': `<${links.unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    });
    sent++;
  }
  return sent;
}
