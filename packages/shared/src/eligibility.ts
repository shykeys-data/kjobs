import { AFRICAN_COUNTRIES, countryByIso, isAfrican } from './countries.js';

/**
 * Who can apply to a job.
 * - COUNTRIES: only the countries in the job's country list (also used for
 *   on-site and hybrid jobs, where the list holds the job's location).
 * - AFRICA: any African country.
 * - EMEA: Europe, the Middle East and Africa (Africa included).
 * - WORLDWIDE: anyone, anywhere.
 * - NOT_AFRICA: the job names places outside Africa only. Never published.
 * - UNCLEAR: no usable location. Goes to moderation.
 */
export const ELIGIBILITY = ['COUNTRIES', 'AFRICA', 'EMEA', 'WORLDWIDE', 'NOT_AFRICA', 'UNCLEAR'] as const;
export type Eligibility = (typeof ELIGIBILITY)[number];

export const WORKPLACE = ['REMOTE', 'HYBRID', 'ONSITE'] as const;
export type Workplace = (typeof WORKPLACE)[number];

export interface EligibilityResult {
  eligibility: Eligibility;
  /** ISO2 codes of African countries named, upper case, no duplicates. */
  countries: string[];
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Every alias with its country, longest first, so "South Africa" wins over "Africa". */
const ALIASES: { re: RegExp; iso2: string; len: number }[] = AFRICAN_COUNTRIES.flatMap((c) =>
  [c.name, c.demonym, ...c.aliases]
    // "Congolese" and "Guinean" are shared by two countries; skip ambiguous demonyms.
    .filter((a) => !['Congolese', 'Guinean', 'Somali'].includes(a))
    .map((a) => stripAccents(a).toLowerCase())
    .map((a) => ({ re: new RegExp(`(^|[^a-z])${escapeRe(a)}(?![a-z])`, 'g'), iso2: c.iso2, len: a.length })),
).sort((a, b) => b.len - a.len);

/** Names that contain an African alias but are not African. Removed before matching. */
const FALSE_FRIENDS = [/papua new guinea/g, /new guinea/g, /chad\s+[a-z]+son/g];

const WORLDWIDE_RE = /(^|[^a-z])(worldwide|world wide|anywhere|global(ly)?|all countries|any country|work from anywhere|fully distributed)(?![a-z])/;
const AFRICA_RE = /(^|[^a-z])(africa|african|pan[- ]african|sub[- ]saharan)(?![a-z])/;
const EMEA_RE = /(^|[^a-z])(emea|europe,? (the )?middle east,? (and|&) africa)(?![a-z])/;
const NON_AFRICA_RE =
  /(^|[^a-z])(us|usa|u\.s\.?a?\.?|united states|america|americas|north america|canada|uk|u\.k\.|united kingdom|england|britain|europe|european union|eu|eea|latam|latin america|south america|apac|asia|asia[- ]pacific|australia|new zealand|india|philippines|germany|france|spain|portugal|netherlands|poland|ireland|brazil|mexico|argentina|colombia|japan|singapore|china|est|pst|cst|cet|gmt-[0-9]+)(?![a-z])/;
const ANYWHERE_RESTRICTED_RE = /(anywhere|worldwide|remote)\s*(in|within|across|from)\s+(the\s+)?(us|usa|united states|uk|united kingdom|europe|eu|canada|latam|north america)/;

/**
 * Reads location text from a job post ("Remote - Nigeria, Kenya", "EMEA",
 * "Anywhere", "Lagos, NG") and returns who can apply.
 */
export function parseEligibility(...texts: (string | null | undefined)[]): EligibilityResult {
  let t = stripAccents(texts.filter(Boolean).join(' | ')).toLowerCase().replace(/\s+/g, ' ').trim();
  if (!t) return { eligibility: 'UNCLEAR', countries: [] };
  for (const re of FALSE_FRIENDS) t = t.replace(re, ' ');

  if (ANYWHERE_RESTRICTED_RE.test(t) && !AFRICA_RE.test(t) && !EMEA_RE.test(t)) {
    // "Remote in the US": a place outside Africa, even though it says remote.
    const named = findCountries(t);
    if (named.countries.length === 0) return { eligibility: 'NOT_AFRICA', countries: [] };
  }

  const { countries, rest } = findCountries(t);
  if (EMEA_RE.test(rest)) return { eligibility: 'EMEA', countries };
  if (AFRICA_RE.test(rest)) return { eligibility: 'AFRICA', countries };
  if (countries.length > 0) return { eligibility: 'COUNTRIES', countries };
  if (WORLDWIDE_RE.test(rest)) return { eligibility: 'WORLDWIDE', countries: [] };
  if (NON_AFRICA_RE.test(rest)) return { eligibility: 'NOT_AFRICA', countries: [] };
  // ISO codes written alone, e.g. "Lagos, NG" is caught by the city; "NG" alone here.
  const codes = [...rest.matchAll(/(^|[^a-z])([a-z]{2})(?![a-z])/g)].map((m) => m[2]!.toUpperCase()).filter((c) => isAfrican(c) && c !== 'NA');
  if (codes.length > 0) return { eligibility: 'COUNTRIES', countries: [...new Set(codes)] };
  return { eligibility: 'UNCLEAR', countries: [] };
}

function findCountries(text: string): { countries: string[]; rest: string } {
  let rest = text;
  const found: string[] = [];
  for (const a of ALIASES) {
    a.re.lastIndex = 0;
    if (a.re.test(rest)) {
      if (!found.includes(a.iso2)) found.push(a.iso2);
      a.re.lastIndex = 0;
      rest = rest.replace(a.re, (_m, pre: string) => `${pre} `);
    }
  }
  return { countries: found, rest };
}

/** Can someone living in `iso2` apply to this job? */
export function isOpenTo(eligibility: Eligibility, jobCountries: readonly string[], iso2: string): boolean {
  const c = iso2.toUpperCase();
  switch (eligibility) {
    case 'WORLDWIDE':
      return true;
    case 'AFRICA':
    case 'EMEA':
      return isAfrican(c);
    case 'COUNTRIES':
      return jobCountries.includes(c);
    case 'NOT_AFRICA':
    case 'UNCLEAR':
      return false;
  }
}

export interface Badge {
  label: string;
  /** Background and text colours from the brand system; each pair passes 4.5:1. */
  bg: string;
  fg: string;
  tone: 'open' | 'africa' | 'emea' | 'worldwide' | 'closed';
}

/** The eligibility badge shown on cards and job pages, from the visitor's point of view. */
export function eligibilityBadge(eligibility: Eligibility, jobCountries: readonly string[], visitorIso2: string): Badge {
  const name = countryByIso(visitorIso2)?.name ?? visitorIso2;
  switch (eligibility) {
    case 'AFRICA':
      return { label: 'Africa-wide', bg: '#CCFBF1', fg: '#115E59', tone: 'africa' };
    case 'EMEA':
      return { label: 'Africa/EMEA', bg: '#EDE9FE', fg: '#5B21B6', tone: 'emea' };
    case 'WORLDWIDE':
      return { label: 'Worldwide', bg: '#EEF2F7', fg: '#334155', tone: 'worldwide' };
    case 'COUNTRIES':
      return jobCountries.includes(visitorIso2.toUpperCase())
        ? { label: `Open to ${name}`, bg: '#DCFCE7', fg: '#166534', tone: 'open' }
        : { label: `Not open to ${name}`, bg: '#FEE2E2', fg: '#991B1B', tone: 'closed' };
    default:
      return { label: `Not open to ${name}`, bg: '#FEE2E2', fg: '#991B1B', tone: 'closed' };
  }
}
