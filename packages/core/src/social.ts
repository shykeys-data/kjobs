import { countryByIso } from '@kjobs/shared';
import type { Database, SocialChannel } from '@kjobs/db';
import { sql } from 'kysely';
import type { Config } from './config.js';
import type { JobDetail } from './jobs.js';

function whoCanApply(job: Pick<JobDetail, 'eligibility' | 'countries'>): string {
  if (job.eligibility === 'AFRICA') return 'Anyone in Africa';
  if (job.eligibility === 'EMEA') return 'Africa, Europe and the Middle East';
  if (job.eligibility === 'WORLDWIDE') return 'Anyone, worldwide';
  const names = job.countries.map((c) => countryByIso(c)?.name ?? c);
  return names.length > 4 ? `${names.slice(0, 4).join(', ')} and ${names.length - 4} more` : names.join(', ');
}

function escapeTg(s: string): string {
  return s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
}

export function telegramText(job: JobDetail, url: string): string {
  return [
    `<b>${escapeTg(job.title)}</b>`,
    `${escapeTg(job.company.name)}${job.workplace === 'REMOTE' ? ' · Remote' : ''}`,
    `Who can apply: ${escapeTg(whoCanApply(job))}`,
    job.hasSalary ? `Pay: ${escapeTg(job.salaryText)}` : null,
    '',
    `Details and apply: ${url}`,
  ]
    .filter((l) => l !== null)
    .join('\n');
}

export function linkedinText(job: JobDetail): string {
  return `${job.title} at ${job.company.name}${job.workplace === 'REMOTE' ? ' (remote)' : ''}.\nWho can apply: ${whoCanApply(job)}.${job.hasSalary ? `\nPay: ${job.salaryText}.` : ''}\n\nWe never charge job seekers. Apply on the employer's page.`;
}

async function postedToday(db: Database, channel: SocialChannel): Promise<number> {
  const r = await db
    .selectFrom('social_posts')
    .select(sql<number>`COUNT(*)`.as('n'))
    .where('channel', '=', channel)
    .where('status', '=', 'posted')
    .where('posted_at', '>=', new Date(Date.now() - 86_400_000))
    .executeTakeFirst();
  return Number(r?.n ?? 0);
}

export function enabledChannels(config: Config): SocialChannel[] {
  const out: SocialChannel[] = [];
  if (config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_CHANNEL) out.push('telegram');
  if (config.LINKEDIN_ACCESS_TOKEN && config.LINKEDIN_ORG_URN) out.push('linkedin');
  // X is built and tested, then switched off until the owners turn it on.
  if (config.SOCIAL_X_ENABLED && config.X_BEARER_TOKEN) out.push('x');
  return out;
}

/** Posts one live job to each switched-on channel, once per channel, within the daily limit. */
export async function postJobToSocial(db: Database, config: Config, job: JobDetail, fetchFn: typeof fetch = fetch): Promise<Record<string, string>> {
  const result: Record<string, string> = {};
  if (!config.isProduction) return { all: 'skipped: only production posts to social' };
  const url = `${config.PUBLIC_URL}${job.path}?utm_source=social`;
  for (const channel of enabledChannels(config)) {
    const ins = await db.insertInto('social_posts').values({ job_id: job.id, channel }).ignore().executeTakeFirst();
    if (!Number(ins.numInsertedOrUpdatedRows ?? 0)) {
      result[channel] = 'already posted';
      continue;
    }
    if ((await postedToday(db, channel)) >= config.SOCIAL_DAILY_LIMIT) {
      await db.updateTable('social_posts').set({ status: 'skipped', error: 'daily limit' }).where('job_id', '=', job.id).where('channel', '=', channel).execute();
      result[channel] = 'skipped: daily limit';
      continue;
    }
    try {
      let externalId = '';
      let cost = '0';
      if (channel === 'telegram') {
        const res = await fetchFn(`https://api.telegram.org/bot${config.TELEGRAM_BOT_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: config.TELEGRAM_CHANNEL, text: telegramText(job, url), parse_mode: 'HTML' }),
        });
        const body = (await res.json()) as { ok: boolean; result?: { message_id: number }; description?: string };
        if (!body.ok) throw new Error(body.description ?? `Telegram HTTP ${res.status}`);
        externalId = String(body.result?.message_id ?? '');
      } else if (channel === 'linkedin') {
        const res = await fetchFn('https://api.linkedin.com/rest/posts', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${config.LINKEDIN_ACCESS_TOKEN}`,
            'Content-Type': 'application/json',
            'LinkedIn-Version': process.env.LINKEDIN_VERSION ?? '202511',
            'X-Restli-Protocol-Version': '2.0.0',
          },
          body: JSON.stringify({
            author: config.LINKEDIN_ORG_URN,
            commentary: linkedinText(job),
            visibility: 'PUBLIC',
            distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
            content: { article: { source: url, title: `${job.title} at ${job.company.name}` } },
            lifecycleState: 'PUBLISHED',
            isReshareDisabledByAuthor: false,
          }),
        });
        if (res.status !== 201) throw new Error(`LinkedIn HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
        externalId = res.headers.get('x-restli-id') ?? '';
      } else if (channel === 'x') {
        const res = await fetchFn('https://api.x.com/2/tweets', {
          method: 'POST',
          headers: { Authorization: `Bearer ${config.X_BEARER_TOKEN}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: `${job.title} at ${job.company.name}. Who can apply: ${whoCanApply(job)}.\n${url}` }),
        });
        if (res.status !== 201) throw new Error(`X HTTP ${res.status}`);
        externalId = ((await res.json()) as { data?: { id: string } }).data?.id ?? '';
        cost = '0.2000';
      }
      await db.updateTable('social_posts').set({ status: 'posted', external_id: externalId, cost_usd: cost, posted_at: new Date() }).where('job_id', '=', job.id).where('channel', '=', channel).execute();
      result[channel] = 'posted';
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await db.updateTable('social_posts').set({ status: 'failed', error: msg.slice(0, 500) }).where('job_id', '=', job.id).where('channel', '=', channel).execute();
      result[channel] = `failed: ${msg}`;
    }
  }
  return result;
}
