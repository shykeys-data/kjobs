import { z } from 'zod';

// In the browser our security policy blocks generated code. Zod tries it once and Chrome logs a violation, so tell it not to.
if ('window' in globalThis) z.config({ jitless: true });
import { AFRICAN_COUNTRIES } from './countries.js';
import { CATEGORIES } from './categories.js';

const isoCodes = AFRICAN_COUNTRIES.map((c) => c.iso2) as [string, ...string[]];
const categorySlugs = CATEGORIES.map((c) => c.slug) as [string, ...string[]];

export const countryCode = z
  .string()
  .trim()
  .transform((s) => s.toUpperCase())
  .pipe(z.enum(isoCodes));

/** Who-can-apply filters on the search page. */
export const WHO_CAN_APPLY = ['open', 'africa', 'emea', 'worldwide'] as const;

const csv = <T extends z.ZodType<string, string>>(item: T) =>
  z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) => (v === undefined ? [] : (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean)))
    .pipe(z.array(item));

export const searchQuerySchema = z.object({
  q: z.string().trim().max(100).optional().default(''),
  country: countryCode.optional(),
  workplace: z.enum(['remote', 'onsite', 'any']).optional().default('remote'),
  who: csv(z.enum(WHO_CAN_APPLY)),
  category: z.enum(categorySlugs).optional(),
  type: csv(z.enum(['full_time', 'part_time', 'contract', 'internship'])),
  salary: z
    .enum(['1', 'true'])
    .optional()
    .transform((v) => v !== undefined),
  verified: z
    .enum(['1', 'true'])
    .optional()
    .transform((v) => v !== undefined),
  sort: z.enum(['newest', 'relevance']).optional().default('newest'),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});
export type SearchQuery = z.infer<typeof searchQuerySchema>;

export const alertCreateSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  country: countryCode,
  q: z.string().trim().max(100).optional().default(''),
  category: z.enum(categorySlugs).optional(),
  workplace: z.enum(['remote', 'onsite', 'any']).optional().default('remote'),
  frequency: z.enum(['instant', 'daily', 'weekly']).optional().default('daily'),
  /** Set by the site from the page's address, never from the form. */
  locale: z.enum(['en', 'fr']).optional().default('en'),
});
export type AlertCreate = z.infer<typeof alertCreateSchema>;

export const REPORT_REASONS = ['scam', 'fee_requested', 'closed', 'wrong_country', 'duplicate', 'other'] as const;
export const reportCreateSchema = z.object({
  reason: z.enum(REPORT_REASONS),
  detail: z.string().trim().max(1000).optional().default(''),
  email: z.string().trim().toLowerCase().email().max(254).optional().or(z.literal('').transform(() => undefined)),
});
export type ReportCreate = z.infer<typeof reportCreateSchema>;

/** A web address that starts with http:// or https:// (no javascript:, data: or other schemes). */
const webUrl = z.string().trim().url().regex(/^https?:\/\//i, 'Use a web address that starts with https://');

export const EMPLOYMENT_TYPES = ['full_time', 'part_time', 'contract', 'internship'] as const;

export const jobPostSchema = z
  .object({
    title: z.string().trim().min(4).max(120),
    companyName: z.string().trim().min(2).max(120),
    companyWebsite: webUrl.max(255),
    contactEmail: z.string().trim().toLowerCase().email().max(254),
    workplace: z.enum(['REMOTE', 'HYBRID', 'ONSITE']),
    who: z.enum(['COUNTRIES', 'AFRICA', 'EMEA', 'WORLDWIDE']),
    countries: z.array(countryCode).max(54).default([]),
    city: z.string().trim().max(80).optional().default(''),
    employmentType: z.enum(EMPLOYMENT_TYPES),
    category: z.enum(categorySlugs),
    salaryMin: z.coerce.number().int().positive().max(100_000_000).optional(),
    salaryMax: z.coerce.number().int().positive().max(100_000_000).optional(),
    salaryCurrency: z.string().trim().toUpperCase().length(3).optional(),
    salaryPeriod: z.enum(['HOUR', 'MONTH', 'YEAR']).optional(),
    description: z.string().trim().min(200).max(20_000),
    applyUrl: webUrl.max(500).optional().or(z.literal('').transform(() => undefined)),
    applyEmail: z.string().trim().toLowerCase().email().max(254).optional().or(z.literal('').transform(() => undefined)),
  })
  .refine((v) => v.applyUrl || v.applyEmail, { path: ['applyUrl'], message: 'Add a link or an email where people apply.' })
  .refine((v) => v.who !== 'COUNTRIES' || v.countries.length > 0, { path: ['countries'], message: 'Pick at least one country.' })
  .refine((v) => !(v.salaryMin && v.salaryMax) || v.salaryMin <= v.salaryMax, { path: ['salaryMax'], message: 'The top of the range must be at least the bottom.' })
  .refine((v) => (!v.salaryMin && !v.salaryMax) || (v.salaryCurrency && v.salaryPeriod), { path: ['salaryCurrency'], message: 'Add the currency and whether the pay is per hour, month or year.' });
export type JobPost = z.infer<typeof jobPostSchema>;

export const staffLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).max(200),
  totp: z.string().trim().regex(/^\d{6}$/).optional(),
});

export const magicLinkSchema = z.object({ email: z.string().trim().toLowerCase().email().max(254) });
