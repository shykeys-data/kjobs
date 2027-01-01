import { CATEGORIES, countryByIso, eligibilityBadge, formatSalary, jobPath, type Badge, type Eligibility, type SearchQuery } from '@kjobs/shared';
import { CITIES, type City } from '@kjobs/shared';
import type { Database } from '@kjobs/db';
import { sql, type ExpressionBuilder, type SqlBool, type Expression } from 'kysely';
import type { DB } from '@kjobs/db';
import { excerpt } from './util/html.js';

export interface JobCard {
  id: number;
  path: string;
  title: string;
  company: { name: string; slug: string; logoUrl: string | null; verified: boolean };
  workplace: 'REMOTE' | 'HYBRID' | 'ONSITE';
  eligibility: Eligibility;
  countries: string[];
  badge: Badge;
  locationText: string | null;
  employmentType: string | null;
  categorySlug: string;
  salaryText: string;
  /** The raw figures behind salaryText, so pages can word pay in their own language. */
  salary: { min: number | null; max: number | null; currency: string | null; period: string | null };
  hasSalary: boolean;
  postedAt: string;
  /** When Korrect Jobs first saw the job. Drives the "new since your last visit" badge. */
  addedAt: string;
  source: { slug: string; name: string; tier: string; credit: string | null };
}

export interface SearchResult {
  items: JobCard[];
  nextCursor: string | null;
  total: number;
  counts: { open: number; africa: number; emea: number; worldwide: number };
}

type JobsEB = ExpressionBuilder<DB, 'jobs'>;

/** Jobs open to applicants living in `iso2`. */
export function openTo(eb: JobsEB, iso2: string): Expression<SqlBool> {
  return eb.or([
    eb('jobs.eligibility', 'in', ['AFRICA', 'EMEA', 'WORLDWIDE']),
    eb.and([
      eb('jobs.eligibility', '=', 'COUNTRIES'),
      eb.exists(eb.selectFrom('job_countries as jc').select(sql`1`.as('one')).whereRef('jc.job_id', '=', 'jobs.id').where('jc.country_iso2', '=', iso2)),
    ]),
  ]);
}

function inCountryList(eb: JobsEB, iso2: string): Expression<SqlBool> {
  return eb.and([
    eb('jobs.eligibility', '=', 'COUNTRIES'),
    eb.exists(eb.selectFrom('job_countries as jc').select(sql`1`.as('one')).whereRef('jc.job_id', '=', 'jobs.id').where('jc.country_iso2', '=', iso2)),
  ]);
}

/**
 * Turns a search box entry into a MySQL boolean FULLTEXT query. Words of 3+ letters
 * must all appear (prefix match); shorter words such as "QA" go to a title LIKE.
 */
export function toFulltext(q: string): { boolean: string | null; short: string[] } {
  const words = q
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s.#+-]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  const long = words.filter((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length >= 3).map((w) => `+${w.replace(/[+\-<>()~*"@]/g, '')}*`);
  const short = words.filter((w) => w.replace(/[^\p{L}\p{N}]/gu, '').length < 3).map((w) => w.replace(/[%_\\]/g, ''));
  return { boolean: long.length ? long.join(' ') : null, short };
}

function encodeCursor(c: { p: string; i: number } | { o: number }): string {
  return Buffer.from(JSON.stringify(c)).toString('base64url');
}

function decodeCursor(s: string | undefined): { p: string; i: number } | { o: number } | null {
  if (!s) return null;
  try {
    const v = JSON.parse(Buffer.from(s, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (typeof v.o === 'number' && v.o >= 0 && v.o <= 5000) return { o: v.o };
    if (typeof v.p === 'string' && typeof v.i === 'number' && !Number.isNaN(Date.parse(v.p))) return { p: v.p, i: v.i };
  } catch {
    /* a bad cursor starts from the top */
  }
  return null;
}

/** Shared filters for search and its counts. */
export function applyFilters(q: SearchQuery, opts: { includeWho: boolean }) {
  return (eb: JobsEB) => {
    const parts: Expression<SqlBool>[] = [eb('jobs.status', '=', 'live')];
    if (q.workplace === 'remote') parts.push(eb('jobs.workplace', '=', 'REMOTE'));
    if (q.workplace === 'onsite') parts.push(eb('jobs.workplace', 'in', ['ONSITE', 'HYBRID']));
    if (q.country) {
      if (q.workplace === 'onsite') parts.push(inCountryList(eb, q.country));
      else if (opts.includeWho && q.who.length) {
        const ors: Expression<SqlBool>[] = [];
        if (q.who.includes('open')) ors.push(inCountryList(eb, q.country));
        if (q.who.includes('africa')) ors.push(eb('jobs.eligibility', '=', 'AFRICA'));
        if (q.who.includes('emea')) ors.push(eb('jobs.eligibility', '=', 'EMEA'));
        if (q.who.includes('worldwide')) ors.push(eb('jobs.eligibility', '=', 'WORLDWIDE'));
        parts.push(eb.or(ors));
      } else parts.push(openTo(eb, q.country));
    } else {
      parts.push(eb('jobs.eligibility', 'in', ['COUNTRIES', 'AFRICA', 'EMEA', 'WORLDWIDE']));
    }
    if (q.category) parts.push(eb('jobs.category_slug', '=', q.category));
    if (q.type.length) parts.push(eb('jobs.employment_type', 'in', q.type));
    if (q.salary) parts.push(eb.or([eb('jobs.salary_min', 'is not', null), eb('jobs.salary_max', 'is not', null)]));
    if (q.verified) parts.push(eb.exists(eb.selectFrom('companies as vc').select(sql`1`.as('one')).whereRef('vc.id', '=', 'jobs.company_id').where('vc.verified_at', 'is not', null)));
    if (q.q) {
      const ft = toFulltext(q.q);
      if (ft.boolean) parts.push(sql<SqlBool>`MATCH(jobs.title, jobs.description_text) AGAINST (${ft.boolean} IN BOOLEAN MODE)`);
      for (const s of ft.short) if (s) parts.push(eb('jobs.title', 'like', `%${s}%`));
    }
    return eb.and(parts);
  };
}

const CARD_COLUMNS = [
  'jobs.id',
  'jobs.title',
  'jobs.workplace',
  'jobs.eligibility',
  'jobs.location_text',
  'jobs.employment_type',
  'jobs.category_slug',
  'jobs.salary_min',
  'jobs.salary_max',
  'jobs.salary_currency',
  'jobs.salary_period',
  'jobs.posted_at',
  'jobs.first_seen_at',
  'companies.name as company_name',
  'companies.slug as company_slug',
  'companies.logo_url',
  'companies.logo_file',
  'companies.logo_checked_at',
  'companies.verified_at',
  'sources.slug as source_slug',
  'sources.name as source_name',
  'sources.tier',
  'sources.credit_text',
  'sources.show_logo',
] as const;

export type CardRow = {
  id: number;
  title: string;
  workplace: 'REMOTE' | 'HYBRID' | 'ONSITE';
  eligibility: Eligibility;
  location_text: string | null;
  employment_type: string | null;
  category_slug: string;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: string | null;
  first_seen_at: Date | string;
  posted_at: Date | string;
  company_name: string;
  company_slug: string;
  logo_url: string | null;
  logo_file: string | null;
  logo_checked_at: Date | string | null;
  verified_at: Date | string | null;
  source_slug: string;
  source_name: string;
  tier: string;
  credit_text: string | null;
  show_logo: number;
};

export async function countriesFor(db: Database, ids: number[]): Promise<Map<number, string[]>> {
  const map = new Map<number, string[]>();
  if (!ids.length) return map;
  const rows = await db.selectFrom('job_countries').select(['job_id', 'country_iso2']).where('job_id', 'in', ids).execute();
  for (const r of rows) map.set(r.job_id, [...(map.get(r.job_id) ?? []), r.country_iso2]);
  return map;
}

export function toCard(r: CardRow, countries: string[], visitor: string): JobCard {
  return {
    id: r.id,
    path: jobPath(r.title, r.company_name, r.id),
    title: r.title,
    company: { name: r.company_name, slug: r.company_slug, logoUrl: r.show_logo ? logoUrlOf(r) : null, verified: Boolean(r.verified_at) },
    workplace: r.workplace,
    eligibility: r.eligibility,
    countries,
    badge: eligibilityBadge(r.eligibility, countries, visitor),
    locationText: r.location_text,
    employmentType: r.employment_type,
    categorySlug: r.category_slug,
    salaryText: formatSalary(r.salary_min, r.salary_max, r.salary_currency, r.salary_period),
    salary: { min: r.salary_min, max: r.salary_max, currency: r.salary_currency, period: r.salary_period },
    hasSalary: Boolean(r.salary_min || r.salary_max),
    postedAt: new Date(r.posted_at).toISOString(),
    addedAt: new Date(r.first_seen_at).toISOString(),
    source: { slug: r.source_slug, name: r.source_name, tier: r.tier, credit: r.credit_text },
  };
}

export function cardsQuery(db: Database) {
  return db
    .selectFrom('jobs')
    .innerJoin('companies', 'companies.id', 'jobs.company_id')
    .innerJoin('sources', 'sources.id', 'jobs.source_id')
    .select([...CARD_COLUMNS]);
}

export async function searchJobs(db: Database, q: SearchQuery, visitorIso2: string): Promise<SearchResult> {
  const cursor = decodeCursor(q.cursor);
  const relevance = q.sort === 'relevance' && q.q && toFulltext(q.q).boolean;
  let query = cardsQuery(db).where(applyFilters(q, { includeWho: true }));

  if (relevance) {
    const ft = toFulltext(q.q).boolean!;
    const offset = cursor && 'o' in cursor ? cursor.o : 0;
    query = query.orderBy(sql`MATCH(jobs.title, jobs.description_text) AGAINST (${ft} IN BOOLEAN MODE)`, 'desc').orderBy('jobs.id', 'desc').offset(offset);
  } else {
    if (cursor && 'p' in cursor) {
      const p = new Date(cursor.p);
      // Written out as OR so MySQL can use the (status, workplace, posted_at, id) index.
      query = query.where((eb) => eb.or([eb('jobs.posted_at', '<', p), eb.and([eb('jobs.posted_at', '=', p), eb('jobs.id', '<', cursor.i)])]));
    }
    query = query.orderBy('jobs.posted_at', 'desc').orderBy('jobs.id', 'desc');
  }

  const rows = (await query.limit(q.limit + 1).execute()) as CardRow[];
  const page = rows.slice(0, q.limit);
  const countries = await countriesFor(db, page.map((r) => r.id));
  const visitor = q.country ?? visitorIso2;
  const items = page.map((r) => toCard(r, countries.get(r.id) ?? [], visitor));

  let nextCursor: string | null = null;
  if (rows.length > q.limit) {
    const last = page[page.length - 1]!;
    nextCursor = relevance
      ? encodeCursor({ o: (cursor && 'o' in cursor ? cursor.o : 0) + q.limit })
      : encodeCursor({ p: new Date(last.posted_at).toISOString(), i: last.id });
  }

  const counts = await whoCounts(db, q);
  const total = q.who.length === 0 ? counts.open + counts.africa + counts.emea + counts.worldwide : await countJobs(db, q);
  return { items, nextCursor, total, counts };
}

async function countJobs(db: Database, q: SearchQuery): Promise<number> {
  const r = await db.selectFrom('jobs').select((eb) => eb.fn.countAll<number>().as('n')).where(applyFilters(q, { includeWho: true })).executeTakeFirst();
  return Number(r?.n ?? 0);
}

/** Counts for each "Who can apply" filter, with every other filter applied. */
export async function whoCounts(db: Database, q: SearchQuery): Promise<SearchResult['counts']> {
  if (!q.country || q.workplace === 'onsite') {
    const n = await countJobs(db, { ...q, who: [] });
    return { open: n, africa: 0, emea: 0, worldwide: 0 };
  }
  const iso = q.country;
  const r = await db
    .selectFrom('jobs')
    .select([
      sql<number>`SUM(jobs.eligibility = 'COUNTRIES')`.as('open'),
      sql<number>`SUM(jobs.eligibility = 'AFRICA')`.as('africa'),
      sql<number>`SUM(jobs.eligibility = 'EMEA')`.as('emea'),
      sql<number>`SUM(jobs.eligibility = 'WORLDWIDE')`.as('worldwide'),
    ])
    .where(applyFilters({ ...q, who: [] }, { includeWho: false }))
    .where((eb) => openTo(eb, iso))
    .executeTakeFirst();
  return { open: Number(r?.open ?? 0), africa: Number(r?.africa ?? 0), emea: Number(r?.emea ?? 0), worldwide: Number(r?.worldwide ?? 0) };
}

export interface JobDetail extends JobCard {
  descriptionHtml: string;
  excerpt: string;
  applyUrl: string | null;
  applyEmail: string | null;
  sourceUrl: string | null;
  validThrough: string | null;
  status: 'pending' | 'live' | 'rejected' | 'closed';
  closedAt: string | null;
  companyWebsite: string | null;
  allowGoogleJobs: boolean;
  allowSitemap: boolean;
  scamReasons: string[];
  /** Raw pay figures for JobPosting markup; salaryText is the display form. */
  salary: { min: number | null; max: number | null; currency: string | null; period: string | null };
  /** First time we saw the job and the last time its source still listed it. */
  importedAt: string;
  checkedAt: string | null;
}

export async function getJob(db: Database, id: number, visitorIso2: string): Promise<JobDetail | null> {
  const r = await cardsQuery(db)
    .select([
      'jobs.description_html',
      'jobs.description_text',
      'jobs.apply_url',
      'jobs.apply_email',
      'jobs.source_url',
      'jobs.valid_through',
      'jobs.status',
      'jobs.closed_at',
      'companies.website',
      'sources.allow_google_jobs',
      'sources.allow_sitemap',
      'jobs.first_seen_at',
      'jobs.last_seen_at',
    ])
    .where('jobs.id', '=', id)
    .executeTakeFirst();
  if (!r) return null;
  const countries = (await countriesFor(db, [id])).get(id) ?? [];
  const reasons = await db.selectFrom('job_scam_reasons').select('detail').where('job_id', '=', id).execute();
  return {
    ...toCard(r as unknown as CardRow, countries, visitorIso2),
    descriptionHtml: r.description_html,
    excerpt: excerpt(r.description_text, 155),
    applyUrl: r.apply_url,
    applyEmail: r.apply_email,
    sourceUrl: r.source_url,
    validThrough: r.valid_through ? new Date(r.valid_through).toISOString() : null,
    status: r.status,
    closedAt: r.closed_at ? new Date(r.closed_at).toISOString() : null,
    companyWebsite: r.website,
    allowGoogleJobs: Boolean(r.allow_google_jobs),
    allowSitemap: Boolean(r.allow_sitemap),
    scamReasons: reasons.map((x) => x.detail ?? '').filter(Boolean),
    salary: { min: r.salary_min, max: r.salary_max, currency: r.salary_currency, period: r.salary_period },
    importedAt: new Date(r.first_seen_at).toISOString(),
    checkedAt: r.last_seen_at ? new Date(r.last_seen_at).toISOString() : null,
  };
}

/** Up to `limit` live jobs like this one, open to the visitor. */
export async function similarJobs(db: Database, job: Pick<JobCard, 'id' | 'categorySlug'>, visitorIso2: string, limit = 4): Promise<JobCard[]> {
  const rows = (await cardsQuery(db)
    .where('jobs.status', '=', 'live')
    .where('jobs.id', '!=', job.id)
    .where('jobs.category_slug', '=', job.categorySlug)
    .where((eb) => openTo(eb, visitorIso2))
    .orderBy('jobs.posted_at', 'desc')
    .limit(limit)
    .execute()) as CardRow[];
  const countries = await countriesFor(db, rows.map((r) => r.id));
  return rows.map((r) => toCard(r, countries.get(r.id) ?? [], visitorIso2));
}

/** Newest remote jobs open to a country, for the home page. */
export async function latestRemote(db: Database, iso2: string, limit = 6): Promise<JobCard[]> {
  const rows = (await cardsQuery(db)
    .where('jobs.status', '=', 'live')
    .where('jobs.workplace', '=', 'REMOTE')
    .where((eb) => openTo(eb, iso2))
    .orderBy('jobs.posted_at', 'desc')
    .orderBy('jobs.id', 'desc')
    .limit(limit)
    .execute()) as CardRow[];
  const countries = await countriesFor(db, rows.map((r) => r.id));
  return rows.map((r) => toCard(r, countries.get(r.id) ?? [], iso2));
}

/** Newest on-site and hybrid jobs located in a country. */
export async function latestLocal(db: Database, iso2: string, limit = 5): Promise<JobCard[]> {
  const rows = (await cardsQuery(db)
    .where('jobs.status', '=', 'live')
    .where('jobs.workplace', 'in', ['ONSITE', 'HYBRID'])
    .where((eb) => inCountryList(eb, iso2))
    .orderBy('jobs.posted_at', 'desc')
    .limit(limit)
    .execute()) as CardRow[];
  const countries = await countriesFor(db, rows.map((r) => r.id));
  return rows.map((r) => toCard(r, countries.get(r.id) ?? [], iso2));
}

export interface HubStats {
  country: { iso2: string; name: string; slug: string };
  live: number;
  usdShare: number;
  newThisWeek: number;
  africaWideShare: number;
  categories: { slug: string; name: string; count: number }[];
  updatedAt: string;
}

/** Live counts for a country hub. Every figure comes from live jobs at query time. */
export async function hubStats(db: Database, iso2: string, now = new Date()): Promise<HubStats | null> {
  const c = countryByIso(iso2);
  if (!c) return null;
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const base = db.selectFrom('jobs').where('jobs.status', '=', 'live').where('jobs.workplace', '=', 'REMOTE').where((eb) => openTo(eb, iso2));
  const totals = await base
    .select([
      sql<number>`COUNT(*)`.as('live'),
      sql<number>`SUM(jobs.salary_currency = 'USD')`.as('usd'),
      sql<number>`SUM(jobs.posted_at >= ${weekAgo})`.as('week'),
      sql<number>`SUM(jobs.eligibility = 'AFRICA')`.as('africa'),
    ])
    .executeTakeFirst();
  const cats = await base.select(['jobs.category_slug', sql<number>`COUNT(*)`.as('n')]).groupBy('jobs.category_slug').orderBy('n', 'desc').execute();
  const live = Number(totals?.live ?? 0);
  const pct = (n: unknown) => (live ? Math.round((Number(n ?? 0) / live) * 100) : 0);
  return {
    country: { iso2: c.iso2, name: c.name, slug: c.slug },
    live,
    usdShare: pct(totals?.usd),
    newThisWeek: Number(totals?.week ?? 0),
    africaWideShare: pct(totals?.africa),
    categories: cats.map((r) => ({ slug: r.category_slug, name: CATEGORIES.find((k) => k.slug === r.category_slug)?.name ?? r.category_slug, count: Number(r.n) })),
    updatedAt: now.toISOString(),
  };
}

/** Live remote job counts per African country, for hub links and the 20-job indexing rule. */
export async function countsByCountry(db: Database): Promise<Map<string, number>> {
  const wide = await db
    .selectFrom('jobs')
    .select(sql<number>`COUNT(*)`.as('n'))
    .where('status', '=', 'live')
    .where('workplace', '=', 'REMOTE')
    .where('eligibility', 'in', ['AFRICA', 'EMEA', 'WORLDWIDE'])
    .executeTakeFirst();
  const listed = await db
    .selectFrom('job_countries as jc')
    .innerJoin('jobs', 'jobs.id', 'jc.job_id')
    .select(['jc.country_iso2', sql<number>`COUNT(*)`.as('n')])
    .where('jobs.status', '=', 'live')
    .where('jobs.workplace', '=', 'REMOTE')
    .where('jobs.eligibility', '=', 'COUNTRIES')
    .groupBy('jc.country_iso2')
    .execute();
  const base = Number(wide?.n ?? 0);
  const map = new Map<string, number>();
  const countries = await db.selectFrom('countries').select('iso2').where('is_active', '=', 1).execute();
  for (const c of countries) map.set(c.iso2, base);
  for (const r of listed) map.set(r.country_iso2, base + Number(r.n));
  return map;
}

/** Jobs listed on one company page. The count above them is always the full number. */
const COMPANY_PAGE_JOBS = 200;

export async function getCompany(db: Database, slug: string, visitorIso2: string) {
  const company = await db.selectFrom('companies').selectAll().where('slug', '=', slug).executeTakeFirst();
  if (!company) return null;
  const rows = (await cardsQuery(db).where('jobs.company_id', '=', company.id).where('jobs.status', '=', 'live').orderBy('jobs.posted_at', 'desc').limit(COMPANY_PAGE_JOBS).execute()) as CardRow[];
  const live = await db.selectFrom('jobs').select(sql<number>`COUNT(*)`.as('n')).where('company_id', '=', company.id).where('status', '=', 'live').executeTakeFirstOrThrow();
  const countries = await countriesFor(db, rows.map((r) => r.id));
  return {
    company: { name: company.name, slug: company.slug, website: company.website, logoUrl: logoUrlOf(company), description: company.description, verified: Boolean(company.verified_at) },
    jobs: rows.map((r) => toCard(r, countries.get(r.id) ?? [], visitorIso2)),
    total: Number(live.n),
  };
}

/** Counts the click and returns where to send the applicant. Never collects applications ourselves. */
export async function applyTarget(db: Database, id: number): Promise<{ url: string } | null> {
  const r = await db.selectFrom('jobs').select(['apply_url', 'apply_email', 'source_url', 'status']).where('id', '=', id).executeTakeFirst();
  if (!r || r.status !== 'live') return null;
  await db.updateTable('jobs').set({ apply_clicks: sql`apply_clicks + 1` }).where('id', '=', id).execute();
  const url = [r.apply_url, r.apply_email ? `mailto:${r.apply_email}` : null, r.source_url].find((u) => u && /^(https?:\/\/|mailto:)/i.test(u));
  return url ? { url } : null;
}

/** Ids and dates for the sitemap: live jobs from sources that allow it. */
export async function sitemapJobs(db: Database, limit = 45_000) {
  return db
    .selectFrom('jobs')
    .innerJoin('companies', 'companies.id', 'jobs.company_id')
    .innerJoin('sources', 'sources.id', 'jobs.source_id')
    .select(['jobs.id', 'jobs.title', 'companies.name as company', 'jobs.updated_at'])
    .where('jobs.status', '=', 'live')
    .where('sources.allow_sitemap', '=', 1)
    .orderBy('jobs.posted_at', 'desc')
    .limit(limit)
    .execute();
}

/**
 * The logo to show: our saved copy when we have one; nothing when the download already failed
 * (the page shows the company's letter); otherwise the original address while the copy is pending.
 */
export function logoUrlOf(c: { logo_url: string | null; logo_file?: string | null; logo_checked_at?: Date | string | null }): string | null {
  if (c.logo_file) return `/logos/${c.logo_file}`;
  if (c.logo_checked_at) return null;
  return c.logo_url;
}

/**
 * On-site and hybrid jobs in one city: the tagged city, or one of its names in the location text.
 * Returns the newest first and the total, for the city page.
 */
export async function cityJobs(db: Database, city: City, limit = 40): Promise<{ items: JobCard[]; total: number }> {
  const match = (eb: JobsEB) =>
    eb.or([eb('jobs.city', '=', city.name), ...city.aliases.map((a) => eb('jobs.location_text', 'like', `%${a}%`))]);
  const base = cardsQuery(db)
    .where('jobs.status', '=', 'live')
    .where('jobs.workplace', 'in', ['ONSITE', 'HYBRID'])
    .where((eb) => inCountryList(eb, city.iso2))
    .where((eb) => match(eb));
  const [rows, total] = await Promise.all([
    base.orderBy('jobs.posted_at', 'desc').limit(limit).execute() as Promise<CardRow[]>,
    db
      .selectFrom('jobs')
      .select(sql<number>`COUNT(*)`.as('n'))
      .where('jobs.status', '=', 'live')
      .where('jobs.workplace', 'in', ['ONSITE', 'HYBRID'])
      .where((eb) => inCountryList(eb, city.iso2))
      .where((eb) => match(eb))
      .executeTakeFirst(),
  ]);
  const countries = await countriesFor(db, rows.map((r) => r.id));
  return { items: rows.map((r) => toCard(r, countries.get(r.id) ?? [], city.iso2)), total: Number(total?.n ?? 0) };
}

/** Local job counts for every city, for the sitemap and city links. */
export async function cityCounts(db: Database): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const c of CITIES) out.set(c.slug, (await cityJobs(db, c, 0)).total);
  return out;
}
