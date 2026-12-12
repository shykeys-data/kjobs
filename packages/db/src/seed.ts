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
 */
export const COMPANIES: readonly CompanySeed[] = [
  { slug: 'canonical', name: 'Canonical', website: 'https://canonical.com', ats_type: 'greenhouse', ats_token: 'canonical', ats_enabled: true },
  { slug: 'moniepoint', name: 'Moniepoint', website: 'https://moniepoint.com', ats_type: 'greenhouse', ats_token: 'moniepoint', ats_enabled: true },
  { slug: 'alpaca', name: 'Alpaca', website: 'https://alpaca.markets', ats_type: 'greenhouse', ats_token: 'alpaca', ats_enabled: true },
  { slug: 'customer-io', name: 'Customer.io', website: 'https://customer.io', ats_type: 'greenhouse', ats_token: 'customerio', ats_enabled: true },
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
      .onDuplicateKeyUpdate({ name: c.name, website: c.website })
      .execute();
  }
}
