import { sql } from 'kysely';
import { AFRICAN_COUNTRIES, CATEGORIES } from '@kjobs/shared';
import type { Database } from './client.js';
import type { AtsType, SourceType } from './types.js';

interface SourceSeed {
  slug: string;
  name: string;
  tier: 'A' | 'B' | 'C' | 'D';
  type: SourceType;
  home_url: string;
  terms_url: string | null;
  allow_google_jobs: boolean;
  allow_sitemap: boolean;
  allow_social: boolean;
  /** False when the source bars using its jobs to collect or mail email addresses. Default true. */
  allow_alerts?: boolean;
  show_logo: boolean;
  credit_text: string | null;
  schedule_minutes: number;
  enabled: boolean;
}

/**
 * Where jobs come from, with the rules each source's terms set (checked 10 Dec 2026).
 * Tier C boards: free public APIs only. We Work Remotely is left out: its API terms bar job search services.
 */
export const SOURCES: readonly SourceSeed[] = [
  { slug: 'korrect-jobs', name: 'Korrect Jobs (employer)', tier: 'A', type: 'employer', home_url: 'https://korrectjobs.com', terms_url: null, allow_google_jobs: true, allow_sitemap: true, allow_social: true, show_logo: true, credit_text: null, schedule_minutes: 0, enabled: true },
  { slug: 'greenhouse', name: 'Greenhouse', tier: 'B', type: 'ats', home_url: 'https://www.greenhouse.com', terms_url: 'https://developers.greenhouse.io/job-board.html', allow_google_jobs: true, allow_sitemap: true, allow_social: true, show_logo: true, credit_text: null, schedule_minutes: 240, enabled: true },
  { slug: 'lever', name: 'Lever', tier: 'B', type: 'ats', home_url: 'https://www.lever.co', terms_url: 'https://github.com/lever/postings-api', allow_google_jobs: true, allow_sitemap: true, allow_social: true, show_logo: true, credit_text: null, schedule_minutes: 240, enabled: true },
  { slug: 'ashby', name: 'Ashby', tier: 'B', type: 'ats', home_url: 'https://www.ashbyhq.com', terms_url: 'https://developers.ashbyhq.com/docs/public-job-posting-api', allow_google_jobs: true, allow_sitemap: true, allow_social: true, show_logo: true, credit_text: null, schedule_minutes: 360, enabled: true },
  { slug: 'workable', name: 'Workable', tier: 'B', type: 'ats', home_url: 'https://www.workable.com', terms_url: 'https://workable.readme.io/docs/jobs', allow_google_jobs: true, allow_sitemap: true, allow_social: true, show_logo: true, credit_text: null, schedule_minutes: 360, enabled: true },
  { slug: 'remoteok', name: 'Remote OK', tier: 'C', type: 'board_api', home_url: 'https://remoteok.com', terms_url: 'https://remoteok.com/legal', allow_google_jobs: false, allow_sitemap: true, allow_social: true, show_logo: false, credit_text: 'Remote OK', schedule_minutes: 360, enabled: true },
  { slug: 'jobicy', name: 'Jobicy', tier: 'C', type: 'board_api', home_url: 'https://jobicy.com', terms_url: 'https://github.com/Jobicy/remote-jobs-api', allow_google_jobs: false, allow_sitemap: true, allow_social: true, show_logo: true, credit_text: 'Jobicy', schedule_minutes: 360, enabled: true },
  { slug: 'himalayas', name: 'Himalayas', tier: 'C', type: 'board_api', home_url: 'https://himalayas.app', terms_url: 'https://himalayas.app/docs/remote-jobs-api', allow_google_jobs: false, allow_sitemap: false, allow_social: false, show_logo: true, credit_text: 'Himalayas', schedule_minutes: 1440, enabled: true },
  { slug: 'arbeitnow', name: 'Arbeitnow', tier: 'C', type: 'board_api', home_url: 'https://www.arbeitnow.com', terms_url: 'https://www.arbeitnow.com/blog/job-board-api', allow_google_jobs: false, allow_sitemap: true, allow_social: true, show_logo: true, credit_text: 'Arbeitnow', schedule_minutes: 720, enabled: true },
  { slug: 'teamtailor', name: 'Teamtailor', tier: 'B', type: 'ats', home_url: 'https://www.teamtailor.com', terms_url: 'https://support.teamtailor.com/en/articles/11171756-rss-feed-how-to-guide', allow_google_jobs: true, allow_sitemap: true, allow_social: true, show_logo: true, credit_text: null, schedule_minutes: 360, enabled: true },
  { slug: 'remotejobsorg', name: 'RemoteJobs.org', tier: 'C', type: 'board_api', home_url: 'https://remotejobs.org', terms_url: 'https://remotejobs.org/developers/api', allow_google_jobs: false, allow_sitemap: true, allow_social: true, show_logo: true, credit_text: 'RemoteJobs.org', schedule_minutes: 360, enabled: true },
  { slug: 'recruitee', name: 'Recruitee', tier: 'B', type: 'ats', home_url: 'https://recruitee.com', terms_url: 'https://docs.recruitee.com/reference/offers', allow_google_jobs: true, allow_sitemap: true, allow_social: true, show_logo: true, credit_text: null, schedule_minutes: 360, enabled: true },
  // Remotive's terms: credit and link back; no third-party sites, no collecting emails with its jobs.
  { slug: 'remotive', name: 'Remotive', tier: 'C', type: 'board_api', home_url: 'https://remotive.com', terms_url: 'https://github.com/remotive-com/remote-jobs-api', allow_google_jobs: false, allow_sitemap: false, allow_social: false, allow_alerts: false, show_logo: false, credit_text: 'Remotive', schedule_minutes: 720, enabled: true },
  // Off until Jobgether agrees in writing: section 9 of its Terms of Use. Section 4.5 also bars machine learning, so their yes must cover our job matching.
  { slug: 'jobgether', name: 'Jobgether', tier: 'C', type: 'board_api', home_url: 'https://jobgether.com', terms_url: 'https://jobgether.com/terms-of-use', allow_google_jobs: false, allow_sitemap: false, allow_social: false, allow_alerts: false, show_logo: false, credit_text: 'Jobgether', schedule_minutes: 1440, enabled: false },
  // Off until Working Nomads says yes: its terms bar building a competing product. Switch it on in the back office.
  { slug: 'workingnomads', name: 'Working Nomads', tier: 'C', type: 'board_api', home_url: 'https://www.workingnomads.com', terms_url: 'https://www.workingnomads.com/terms-and-conditions', allow_google_jobs: false, allow_sitemap: true, allow_social: false, show_logo: false, credit_text: 'Working Nomads', schedule_minutes: 720, enabled: false },
];

interface CompanySeed {
  slug: string;
  name: string;
  website: string;
  ats_type: AtsType;
  ats_token: string;
  ats_enabled: boolean;
}

/**
 * Companies whose public careers board lists jobs open to Africa. Checked live on
 * 12 Dec 2026 (jobs total / open to Africa, EMEA or worldwide): Canonical 320/238,
 * Moniepoint 70/52, Alpaca 68/9, Customer.io 16/4.
 * Added 16 Dec 2026 after the same check: Wikimedia 15/15 (Greenhouse), M-KOPA 47/31,
 * Supabase 81/49 and Oyster 16/5 (Ashby), Kuda 2/2 (Workable, Lagos).
 * Paystack, Flutterwave and Andela have Workable boards with no open jobs today, so they
 * start switched off; an admin turns them on once they list jobs (brief, starting company list).
 * Added 19 Dec 2026: Bamboo (Teamtailor, Lagos; 1 open job on the day it was checked).
 * Added 30 Dec 2026 (Recruitee): DVT (Johannesburg and Cape Town), MyRunway (Cape Town), VEO Worldwide
 * Services (Casablanca, Tunis and Sousse), Kodland (remote tutors, Egypt and South Africa). Left out: E-WOR,
 * about 600 near-identical "Co-Founder" adverts repeated city by city.
 * Checked and left out: GitLab (almost all US, UK and Canada roles), Lever boards of the
 * brief's companies (none found).
 */
export const COMPANIES: readonly CompanySeed[] = [
  { slug: 'canonical', name: 'Canonical', website: 'https://canonical.com', ats_type: 'greenhouse', ats_token: 'canonical', ats_enabled: true },
  { slug: 'moniepoint', name: 'Moniepoint', website: 'https://moniepoint.com', ats_type: 'greenhouse', ats_token: 'moniepoint', ats_enabled: true },
  { slug: 'alpaca', name: 'Alpaca', website: 'https://alpaca.markets', ats_type: 'greenhouse', ats_token: 'alpaca', ats_enabled: true },
  { slug: 'customer-io', name: 'Customer.io', website: 'https://customer.io', ats_type: 'greenhouse', ats_token: 'customerio', ats_enabled: true },
  { slug: 'wikimedia-foundation', name: 'Wikimedia Foundation', website: 'https://wikimediafoundation.org', ats_type: 'greenhouse', ats_token: 'wikimedia', ats_enabled: true },
  { slug: 'm-kopa', name: 'M-KOPA', website: 'https://m-kopa.com', ats_type: 'ashby', ats_token: 'm-kopa', ats_enabled: true },
  { slug: 'supabase', name: 'Supabase', website: 'https://supabase.com', ats_type: 'ashby', ats_token: 'supabase', ats_enabled: true },
  { slug: 'oyster', name: 'Oyster', website: 'https://www.oysterhr.com', ats_type: 'ashby', ats_token: 'oyster', ats_enabled: true },
  { slug: 'kuda', name: 'Kuda', website: 'https://kuda.com', ats_type: 'workable', ats_token: 'kuda', ats_enabled: true },
  { slug: 'bamboo', name: 'Bamboo', website: 'https://investbamboo.com', ats_type: 'teamtailor', ats_token: 'bamboo', ats_enabled: true },
  { slug: 'dvt', name: 'DVT', website: 'https://www.dvt.co.za', ats_type: 'recruitee', ats_token: 'dvtcareers', ats_enabled: true },
  { slug: 'myrunway', name: 'MyRunway', website: 'https://myrunway.co.za', ats_type: 'recruitee', ats_token: 'myrunway', ats_enabled: true },
  { slug: 'veo-worldwide-services', name: 'VEO Worldwide Services', website: 'https://veocareers.recruitee.com', ats_type: 'recruitee', ats_token: 'veocareers', ats_enabled: true },
  { slug: 'kodland', name: 'Kodland', website: 'https://www.kodland.org', ats_type: 'recruitee', ats_token: 'kodland', ats_enabled: true },
  { slug: 'paystack', name: 'Paystack', website: 'https://paystack.com', ats_type: 'workable', ats_token: 'paystack', ats_enabled: false },
  { slug: 'flutterwave', name: 'Flutterwave', website: 'https://flutterwave.com', ats_type: 'workable', ats_token: 'flutterwave', ats_enabled: false },
  { slug: 'andela', name: 'Andela', website: 'https://andela.com', ats_type: 'workable', ats_token: 'andela', ats_enabled: false },
];

/** Inserts or updates reference data. Safe to run on every deploy. */
export async function seedReferenceData(db: Database): Promise<void> {
  for (const c of AFRICAN_COUNTRIES) {
    await db
      .insertInto('countries')
      .values({ iso2: c.iso2, name: c.name, slug: c.slug, demonym: c.demonym, is_african: 1, is_active: 1 })
      .onDuplicateKeyUpdate({ name: c.name, slug: c.slug, demonym: c.demonym })
      .execute();
  }
  for (const [i, c] of CATEGORIES.entries()) {
    await db
      .insertInto('categories')
      .values({ slug: c.slug, name: c.name, parent_id: null, sort_order: i })
      .onDuplicateKeyUpdate({ name: c.name, sort_order: i })
      .execute();
  }
  for (const s of SOURCES) {
    const row = {
      ...s,
      allow_google_jobs: s.allow_google_jobs ? 1 : 0,
      allow_sitemap: s.allow_sitemap ? 1 : 0,
      allow_social: s.allow_social ? 1 : 0,
      allow_alerts: s.allow_alerts === false ? 0 : 1,
      show_logo: s.show_logo ? 1 : 0,
      enabled: s.enabled ? 1 : 0,
      terms_checked_at: s.terms_url ? '2026-12-10' : null,
    };
    // Rules come from the terms, so they are refreshed; "enabled" belongs to the admins after the first seed.
    const { enabled: _enabled, ...rules } = row;
    await db.insertInto('sources').values(row).onDuplicateKeyUpdate(rules).execute();
  }
  for (const c of COMPANIES) {
    await db
      .insertInto('companies')
      .values({ ...c, ats_enabled: c.ats_enabled ? 1 : 0 })
      // A company first seen through a job board has no careers feed yet: give it this one.
      // Order matters: MySQL applies these left to right, so ats_type changes last.
      .onDuplicateKeyUpdate({
        name: c.name,
        website: c.website,
        ats_enabled: sql`IF(ats_type = 'none', ${c.ats_enabled ? 1 : 0}, ats_enabled)`,
        ats_token: sql`IF(ats_type = 'none', ${c.ats_token}, ats_token)`,
        ats_type: sql`IF(ats_type = 'none', ${c.ats_type}, ats_type)`,
      })
      .execute();
  }
}
