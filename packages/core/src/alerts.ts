import { badgeLabel, categoryName, countryByIso, countryIn, countryName, formatNumber, formatSalaryIn, withLocale, type AlertCreate, type Locale } from '@kjobs/shared';
import type { Alert, Database } from '@kjobs/db';
import { randomBytes } from 'node:crypto';
import { emailLayout, escapeHtml, type Mailer } from './email.js';
import { hubStats, searchJobs, type JobCard } from './jobs.js';
import { sql } from 'kysely';

const MAX_ALERTS_PER_EMAIL = 10;

function alertLinks(publicUrl: string, token: string, locale: Locale = 'en') {
  const lang = locale === 'fr' ? '&lang=fr' : '';
  return {
    confirm: `${publicUrl}/alerts/confirm?token=${token}${lang}`,
    unsubscribe: `${publicUrl}/alerts/unsubscribe?token=${token}${lang}`,
  };
}

const loc = (a: { locale?: string | null }): Locale => (a.locale === 'fr' ? 'fr' : 'en');

function describe(a: Pick<Alert, 'q' | 'country_iso2' | 'workplace'>, locale: Locale = 'en'): string {
  if (locale === 'fr') {
    const what = a.q ? `offres « ${a.q} »` : 'nouvelles offres';
    return a.workplace === 'onsite' ? `${what} ${countryIn(a.country_iso2, 'fr')}` : `${what} à distance ouvertes ${countryIn(a.country_iso2, 'fr')}`;
  }
  const where = countryByIso(a.country_iso2)?.name ?? a.country_iso2;
  const what = a.q ? `"${a.q}" jobs` : 'new jobs';
  return a.workplace === 'onsite' ? `${what} in ${where}` : `remote ${what} open to ${where}`;
}

/** Email words in each language. */
const MAIL = {
  en: {
    confirmSubject: 'Confirm your Korrect Jobs alert',
    confirmText: (label: string, link: string) => `Tap this link to switch on your alert for ${label}:\n${link}\n\nIf you didn't ask for this, ignore this email and nothing will be sent.`,
    confirmTitle: 'Confirm your job alert',
    confirmHtml: (label: string) => `Tap the button to switch on your alert for <strong>${label}</strong>.`,
    confirmBtn: 'Switch on my alert',
    ignore: "If you didn't ask for this, ignore this email and nothing will be sent.",
    at: 'at',
    digestSubject: (n: number, label: string) => `${n} new job${n === 1 ? '' : 's'}: ${label}`,
    digestTitle: (label: string) => `New jobs: ${label}`,
    unsubscribe: 'Unsubscribe',
    unsubscribeAlert: 'Unsubscribe from this alert',
  },
  fr: {
    confirmSubject: 'Confirmez votre alerte Korrect Jobs',
    confirmText: (label: string, link: string) => `Touchez ce lien pour activer votre alerte : ${label}\n${link}\n\nSi vous n’avez rien demandé, ignorez cet e-mail : nous n’enverrons rien.`,
    confirmTitle: 'Confirmez votre alerte emploi',
    confirmHtml: (label: string) => `Touchez le bouton pour activer votre alerte : <strong>${label}</strong>.`,
    confirmBtn: 'Activer mon alerte',
    ignore: 'Si vous n’avez rien demandé, ignorez cet e-mail : nous n’enverrons rien.',
    at: 'chez',
    digestSubject: (n: number, label: string) => `${n} ${n === 1 ? 'nouvelle offre' : 'nouvelles offres'} : ${label}`,
    digestTitle: (label: string) => `Nouvelles offres : ${label}`,
    unsubscribe: 'Se désinscrire',
    unsubscribeAlert: 'Se désinscrire de cette alerte',
  },
} satisfies Record<Locale, unknown>;

/** Creates an unconfirmed alert and emails the confirmation link. Nothing is sent until it is confirmed. */
export async function createAlert(db: Database, mailer: Mailer, publicUrl: string, input: AlertCreate): Promise<{ status: 'sent' | 'limit' }> {
  const count = await db.selectFrom('alerts').select((eb) => eb.fn.countAll<number>().as('n')).where('email', '=', input.email).where('unsubscribed_at', 'is', null).executeTakeFirst();
  if (Number(count?.n ?? 0) >= MAX_ALERTS_PER_EMAIL) return { status: 'limit' };
  const token = randomBytes(16).toString('hex');
  await db
    .insertInto('alerts')
    .values({ email: input.email, country_iso2: input.country, q: input.q, category_slug: input.category ?? null, workplace: input.workplace, frequency: input.frequency, locale: input.locale ?? 'en', token })
    .execute();
  const locale: Locale = input.locale === 'fr' ? 'fr' : 'en';
  const m = MAIL[locale];
  const links = alertLinks(publicUrl, token, locale);
  const label = describe({ q: input.q, country_iso2: input.country, workplace: input.workplace }, locale);
  await mailer.send({
    to: input.email,
    subject: m.confirmSubject,
    text: m.confirmText(label, links.confirm),
    html: emailLayout(
      m.confirmTitle,
      `<p style="line-height:1.6">${m.confirmHtml(escapeHtml(label))}</p>
<p><a href="${links.confirm}" style="display:inline-block;background:#066BB8;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">${m.confirmBtn}</a></p>
<p style="line-height:1.6;color:#475569">${m.ignore}</p>`,
      '',
      locale,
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

function jobListHtml(publicUrl: string, jobs: JobCard[], locale: Locale = 'en', visitorIso2 = 'NG'): string {
  return jobs
    .map((j) => {
      const badge = locale === 'en' ? j.badge.label : badgeLabel(j.badge.tone, visitorIso2, locale);
      const pay = locale === 'en' ? j.salaryText : formatSalaryIn(j.salary.min, j.salary.max, j.salary.currency, j.salary.period, locale);
      return `<div style="padding:12px 0;border-top:1px solid #E1E7EF">
<a href="${publicUrl}${withLocale(j.path, locale)}" style="color:#042B52;font-weight:700;text-decoration:none">${escapeHtml(j.title)}</a>
<div style="color:#475569;font-size:14px">${escapeHtml(j.company.name)} · ${escapeHtml(badge)} · ${escapeHtml(pay)}</div></div>`;
    })
    .join('');
}

/** Sources whose terms bar using their jobs in emails to subscribers. */
async function noEmailSources(db: Database): Promise<Set<string>> {
  const rows = await db.selectFrom('sources').select('slug').where('allow_alerts', '=', 0).execute();
  return new Set(rows.map((r) => r.slug));
}

async function matchesFor(db: Database, a: Alert, since: Date, limit: number): Promise<JobCard[]> {
  const res = await searchJobs(
    db,
    { q: a.q, country: a.country_iso2, workplace: a.workplace, who: [], category: a.category_slug ?? undefined, type: [], salary: false, verified: false, sort: 'newest', limit: Math.min(50, limit * 4) },
    a.country_iso2,
  );
  const blocked = await noEmailSources(db);
  return res.items.filter((j) => new Date(j.postedAt) > since && !blocked.has(j.source.slug)).slice(0, limit);
}

async function sendDigest(db: Database, mailer: Mailer, publicUrl: string, a: Alert, jobs: JobCard[]): Promise<void> {
  const locale = loc(a);
  const m = MAIL[locale];
  const links = alertLinks(publicUrl, a.token, locale);
  const label = describe(a, locale);
  await mailer.send({
    to: a.email,
    subject: m.digestSubject(jobs.length, label),
    text: `${jobs.map((j) => `${j.title} ${m.at} ${j.company.name}\n${publicUrl}${withLocale(j.path, locale)}`).join('\n\n')}\n\n${m.unsubscribe}: ${links.unsubscribe}`,
    html: emailLayout(m.digestTitle(label), jobListHtml(publicUrl, jobs, locale, a.country_iso2), `<a href="${links.unsubscribe}" style="color:#475569">${m.unsubscribeAlert}</a>`, locale),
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
  if ((await noEmailSources(db)).has(job.source.slug)) return 0;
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

  const monthName = (l: Locale) => new Intl.DateTimeFormat(l === 'fr' ? 'fr-FR' : 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(since);
  const statsCache = new Map<string, { live: number; added: number; top: { slug: string; count: number }[] }>();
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
      stats = { live: s?.live ?? 0, added: Number(added?.n ?? 0), top: (s?.categories ?? []).filter((c) => c.slug !== 'other').slice(0, 3).map((c) => ({ slug: c.slug, count: c.count })) };
      statsCache.set(a.country_iso2, stats);
    }
    const jobs = await matchesFor(db, { ...a, category_slug: null, q: '', workplace: 'remote' }, since, 5);
    const locale = loc(a);
    const fr = locale === 'fr';
    const n = (v: number) => formatNumber(v, locale);
    const links = alertLinks(publicUrl, a.token, locale);
    const hub = `${publicUrl}${withLocale(`/remote-jobs-${country.slug}`, locale)}`;
    const report = `${publicUrl}${withLocale('/remote-jobs-africa-report', locale)}`;
    const name = countryName(country.iso2, locale);
    const top = stats.top.map((c) => `${categoryName(c.slug, locale)} (${c.count})`);
    const intro = fr
      ? `${n(stats.live)} emplois à distance sont ouverts aux personnes qui vivent ${countryIn(country.iso2, 'fr')} sur Korrect Jobs aujourd’hui, et ${n(stats.added)} ont été ajoutés ces 30 derniers jours.`
      : `${n(stats.live)} remote jobs are open to people in ${name} on Korrect Jobs today, and ${n(stats.added)} were added in the last 30 days.`;
    const fields = top.length ? (fr ? `Les domaines les plus fournis : ${top.join(', ')}.` : `The biggest fields: ${top.join(', ')}.`) : '';
    const why = fr ? 'Vous recevez cet e-mail une fois par mois parce que vous avez une alerte Korrect Jobs.' : 'You get this once a month because you have a Korrect Jobs alert.';
    const unsub = fr ? 'Se désinscrire' : 'Unsubscribe';
    const at = fr ? 'chez' : 'at';
    await mailer.send({
      to: a.email,
      subject: fr ? `Votre rapport ${monthName('fr')} des emplois à distance ${countryIn(country.iso2, 'fr')}` : `Your ${monthName('en')} remote jobs report for ${name}`,
      text: `${intro}\n${fields}\n\n${fr ? 'Les dernières offres ouvertes pour vous' : 'Newest jobs open to you'}:\n${jobs.map((j) => `${j.title} ${at} ${j.company.name}\n${publicUrl}${withLocale(j.path, locale)}`).join('\n\n')}\n\n${fr ? `Tous les emplois à distance ouverts ${countryIn(country.iso2, 'fr')}` : `All remote jobs open to ${name}`}: ${hub}\n${fr ? 'Rapport complet' : 'Full report'}: ${report}\n\n${why} ${unsub}: ${links.unsubscribe}`,
      html: emailLayout(
        fr ? `${monthName('fr')} : emplois à distance ouverts ${countryIn(country.iso2, 'fr')}` : `${monthName('en')}: remote jobs open to ${name}`,
        `<p style="line-height:1.6">${intro} ${fields}</p>${jobs.length ? `<h2 style="font-size:17px;margin:20px 0 8px">${fr ? 'Les dernières offres ouvertes pour vous' : 'Newest jobs open to you'}</h2>${jobListHtml(publicUrl, jobs, locale, a.country_iso2)}` : ''}<p style="margin-top:20px"><a href="${hub}" style="display:inline-block;background:#066BB8;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">${fr ? `Voir les ${n(stats.live)} offres` : `See all ${n(stats.live)} jobs`}</a></p><p style="color:#475569">${fr ? `Envie d’une vue d’ensemble ? <a href="${report}">Lisez le rapport en direct</a> pour chaque pays africain.` : `Want the full picture? <a href="${report}">Read the live report</a> for every African country.`}</p>`,
        `${why} <a href="${links.unsubscribe}" style="color:#475569">${unsub}</a>`,
        locale,
      ),
      headers: { 'List-Unsubscribe': `<${links.unsubscribe}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    });
    sent++;
  }
  return sent;
}
