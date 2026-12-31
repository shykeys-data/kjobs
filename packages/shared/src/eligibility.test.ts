import { describe, expect, it } from 'vitest';
import { eligibilityBadge, isOpenTo, parseEligibility } from './eligibility.js';
import { countriesForVisitor } from './countries.js';
import { categorize } from './categories.js';
import { formatSalary, timeAgo } from './format.js';
import { idFromJobSlug, jobPath, slugify } from './slug.js';
import { jobPostSchema, searchQuerySchema } from './schemas.js';

describe('parseEligibility', () => {
  const cases: [string, string, string[]][] = [
    ['Remote - Nigeria, Kenya', 'COUNTRIES', ['NG', 'KE']],
    ['Lagos, Nigeria', 'COUNTRIES', ['NG']],
    ['Remote (Africa)', 'AFRICA', []],
    ['Anywhere in Africa', 'AFRICA', []],
    ['South Africa', 'COUNTRIES', ['ZA']],
    ['Johannesburg', 'COUNTRIES', ['ZA']],
    ['South Africa, Africa', 'AFRICA', ['ZA']],
    ['EMEA', 'EMEA', []],
    ['Remote, EMEA', 'EMEA', []],
    ['Worldwide', 'WORLDWIDE', []],
    ['Anywhere', 'WORLDWIDE', []],
    ['Remote, United States', 'NOT_AFRICA', []],
    ['Remote in the US', 'NOT_AFRICA', []],
    ['Anywhere in Europe', 'NOT_AFRICA', []],
    ['London, UK', 'NOT_AFRICA', []],
    ['Papua New Guinea', 'UNCLEAR', []],
    ['Niger', 'COUNTRIES', ['NE']],
    ['Nigeria', 'COUNTRIES', ['NG']],
    ['South Sudan', 'COUNTRIES', ['SS']],
    ['Equatorial Guinea', 'COUNTRIES', ['GQ']],
    ["Côte d'Ivoire", 'COUNTRIES', ['CI']],
    ['Ivory Coast', 'COUNTRIES', ['CI']],
    ['Remote', 'UNCLEAR', []],
    ['', 'UNCLEAR', []],
    ['Nairobi, KE', 'COUNTRIES', ['KE']],
    ['GH', 'COUNTRIES', ['GH']],
    ['Remote - US, Canada, Nigeria', 'COUNTRIES', ['NG']],
    // Location lines from the Working Nomads feed, 30 Dec 2026.
    ['Europe, Latin America, APAC, Middle East, USA, Canada, Morocco, South Africa', 'COUNTRIES', ['MA', 'ZA']],
    ['Latin America (excluding Costa Rica), Dominican Republic, Philippines, South Africa, Kenya, Nigeria', 'COUNTRIES', ['ZA', 'KE', 'NG']],
    ['Anywhere in PT, MT, CT, ET in the United States', 'NOT_AFRICA', []],
    ['Time zone: CET (+/- 3 hours)', 'EMEA', []],
    ['CET (+/- 3 hours)', 'EMEA', []],
    ['Time zone: CET (+/- 1 hour)', 'NOT_AFRICA', []],
    ['Europe, CET (+/- 3 hours)', 'NOT_AFRICA', []],
    ['Kenya, CET (+/- 3 hours)', 'COUNTRIES', ['KE']],
    ['GMT+2 (± 2 hours)', 'EMEA', []],
    ['the US, Canada, Mexico, the EU, the UK, Norway, Switzerland, Iceland, and Monaco', 'NOT_AFRICA', []],
    ['Worldwide except Nigeria', 'UNCLEAR', []],
    ['Worldwide (excluding Iran)', 'WORLDWIDE', []],
    ['Anywhere in the world', 'WORLDWIDE', []],
    ['Anywhere in Europe or Africa', 'AFRICA', []],
  ];
  it.each(cases)('%s -> %s', (text, eligibility, countries) => {
    const r = parseEligibility(text);
    expect(r.eligibility).toBe(eligibility);
    expect([...r.countries].sort()).toEqual([...countries].sort());
  });

  it('reads several fields together', () => {
    expect(parseEligibility('Remote', 'Kenya')).toEqual({ eligibility: 'COUNTRIES', countries: ['KE'] });
  });
});

describe('isOpenTo and badges', () => {
  it('opens Africa-wide and EMEA jobs to every African country', () => {
    expect(isOpenTo('AFRICA', [], 'GH')).toBe(true);
    expect(isOpenTo('EMEA', [], 'NG')).toBe(true);
    expect(isOpenTo('AFRICA', [], 'US')).toBe(false);
  });
  it('limits country jobs to their list', () => {
    expect(isOpenTo('COUNTRIES', ['NG', 'KE'], 'ke')).toBe(true);
    expect(isOpenTo('COUNTRIES', ['NG', 'KE'], 'GH')).toBe(false);
  });
  it('never opens unclear or non-African jobs', () => {
    expect(isOpenTo('UNCLEAR', [], 'NG')).toBe(false);
    expect(isOpenTo('NOT_AFRICA', [], 'NG')).toBe(false);
  });
  it('labels from the visitor country', () => {
    expect(eligibilityBadge('COUNTRIES', ['KE'], 'KE').label).toBe('Open to Kenya');
    expect(eligibilityBadge('COUNTRIES', ['KE'], 'GH').label).toBe('Not open to Ghana');
    expect(eligibilityBadge('EMEA', [], 'GH').label).toBe('Africa/EMEA');
  });
});

describe('countriesForVisitor', () => {
  it('puts the visitor country first', () => {
    expect(countriesForVisitor('GH')[0]!.iso2).toBe('GH');
  });
  it('falls back to Nigeria, Kenya, Ghana', () => {
    expect(countriesForVisitor('US').slice(0, 3).map((c) => c.iso2)).toEqual(['NG', 'KE', 'GH']);
    expect(countriesForVisitor(null).slice(0, 3).map((c) => c.iso2)).toEqual(['NG', 'KE', 'GH']);
  });
  it('lists all 54 once', () => {
    const list = countriesForVisitor('ZA');
    expect(list).toHaveLength(54);
    expect(new Set(list.map((c) => c.iso2)).size).toBe(54);
  });
});

describe('helpers', () => {
  it('slugs and reads ids back', () => {
    expect(slugify('Senior Backend Engineer (Node.js) & Lead')).toBe('senior-backend-engineer-node-js-and-lead');
    const p = jobPath('Customer Support Specialist', 'Lumen Ledger', 48213);
    expect(p).toBe('/job/customer-support-specialist-at-lumen-ledger-1179');
    expect(idFromJobSlug(p.replace('/job/', ''))).toBe(48213);
  });
  it('categorises titles', () => {
    expect(categorize('Customer Support Specialist')).toBe('customer-support');
    expect(categorize('Technical Support Engineer')).toBe('customer-support');
    expect(categorize('Senior Backend Engineer')).toBe('software-engineering');
    expect(categorize('Accountant')).toBe('finance');
  });
  it('formats pay and time', () => {
    expect(formatSalary(1200, 1600, 'USD', 'MONTH')).toBe('$1,200–$1,600 / month');
    expect(formatSalary(null, null, null, null)).toBe('Salary not stated');
    expect(formatSalary(650000, 900000, 'NGN', 'MONTH')).toBe('₦650,000–₦900,000 / month');
    const now = new Date('2026-12-12T12:00:00Z');
    expect(timeAgo(new Date('2026-12-12T09:00:00Z'), now)).toBe('3 hours ago');
    expect(timeAgo(new Date('2026-12-11T12:00:00Z'), now)).toBe('1 day ago');
  });
  it('validates search queries', () => {
    const q = searchQuerySchema.parse({ q: ' react ', country: 'ng', who: 'open,africa' });
    expect(q).toMatchObject({ q: 'react', country: 'NG', who: ['open', 'africa'], workplace: 'remote', limit: 20 });
    expect(() => searchQuerySchema.parse({ country: 'US' })).toThrow();
  });
  it('requires a way to apply and a country when limited', () => {
    const base = {
      title: 'Customer Support Specialist', companyName: 'Lumen Ledger', companyWebsite: 'https://lumen.example',
      contactEmail: 'hr@lumen.example', workplace: 'REMOTE', who: 'COUNTRIES', countries: [], employmentType: 'full_time',
      category: 'customer-support', description: 'x'.repeat(220),
    };
    const r = jobPostSchema.safeParse(base);
    expect(r.success).toBe(false);
    const ok = jobPostSchema.safeParse({ ...base, countries: ['NG'], applyUrl: 'https://lumen.example/apply' });
    expect(ok.success).toBe(true);
  });
});
