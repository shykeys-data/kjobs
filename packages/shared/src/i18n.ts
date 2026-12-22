/**
 * Languages Korrect Jobs speaks. English lives at the main address, French under /fr/.
 * Everything here is plain data and pure functions, so the site, the worker and the
 * emails share one source for country names, dates, numbers and pay in each language.
 */
import { countryByIso } from './countries.js';
import { CATEGORIES } from './categories.js';

export const LOCALES = ['en', 'fr'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';

/** The cookie that keeps a visitor's language choice for a year. */
export const LANG_COOKIE = 'kj_lang';

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

/** Countries whose visitors are offered French (plan: "Country-based default and the switcher"). */
export const FRENCH_FIRST_COUNTRIES: ReadonlySet<string> = new Set([
  'SN', 'CI', 'CM', 'ML', 'BF', 'NE', 'GN', 'TG', 'BJ', 'GA', 'CG', 'CD', 'CF', 'TD', 'MG', 'DJ', 'KM', 'BI', 'GQ',
  // French until Arabic comes.
  'MA', 'DZ', 'TN', 'MR',
]);

/** The language to suggest for a visitor's country, falling back to their browser's language. */
export function suggestedLocale(iso2: string | null | undefined, acceptLanguage?: string | null): Locale {
  if (iso2 && FRENCH_FIRST_COUNTRIES.has(iso2.toUpperCase())) return 'fr';
  if (iso2 && countryByIso(iso2)) return 'en';
  const first = (acceptLanguage ?? '').split(',')[0]?.trim().toLowerCase() ?? '';
  return first.startsWith('fr') ? 'fr' : 'en';
}

/* ---------- Addresses ---------- */

/** Paths that are the same in every language (APIs, files, form endpoints). */
const SHARED_PATHS = /^\/(api|logos|assets|country|recommend|alerts\/(confirm|unsubscribe)|employers\/verify|robots\.txt|ads\.txt|indexnow\.txt|sitemap\.xml|sitemaps\/|favicon|icon-|apple-touch|site\.webmanifest|logo|og\.png|holding\.js)/;

export function localeFromPath(pathname: string): Locale {
  return pathname === '/fr' || pathname.startsWith('/fr/') ? 'fr' : 'en';
}

/** "/fr/remote-jobs-senegal" → "/remote-jobs-senegal"; "/fr" → "/". */
export function stripLocale(pathname: string): string {
  if (pathname === '/fr' || pathname === '/fr/') return '/';
  return pathname.startsWith('/fr/') ? pathname.slice(3) : pathname;
}

/** Puts a site path in a language: withLocale('/companies', 'fr') → '/fr/companies'. Leaves shared paths, full URLs and anchors alone. */
export function withLocale(path: string, locale: Locale): string {
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  const bare = stripLocale(path);
  if (locale === 'en' || SHARED_PATHS.test(bare)) return bare;
  if (bare === '/') return '/fr/';
  if (bare.startsWith('/?') || bare.startsWith('/#')) return `/fr${bare}`;
  return `/fr${bare}`;
}

/* ---------- Country and city names ---------- */

interface FrName {
  /** "Sénégal" */
  name: string;
  /** With its article: "le Sénégal", "la Côte d'Ivoire", "Madagascar". */
  the: string;
  /** "In" or "to" the country: "au Sénégal", "en Côte d'Ivoire", "aux Comores", "à Madagascar". */
  in: string;
}

const m = (name: string): FrName => ({ name, the: `le ${name}`, in: `au ${name}` });
const f = (name: string): FrName => ({ name, the: `la ${name}`, in: `en ${name}` });
const v = (name: string): FrName => ({ name, the: `l'${name}`, in: `en ${name}` });
const pl = (name: string): FrName => ({ name, the: `les ${name}`, in: `aux ${name}` });
const bare = (name: string): FrName => ({ name, the: name, in: `à ${name}` });

const COUNTRY_FR: Record<string, FrName> = {
  DZ: v('Algérie'), AO: v('Angola'), BJ: m('Bénin'), BW: m('Botswana'), BF: m('Burkina Faso'), BI: m('Burundi'),
  CV: m('Cap-Vert'), CM: m('Cameroun'), CF: f('République centrafricaine'), TD: m('Tchad'), KM: pl('Comores'),
  CG: f('République du Congo'), CD: f('RD Congo'), CI: f("Côte d'Ivoire"), DJ: bare('Djibouti'), EG: v('Égypte'),
  GQ: f('Guinée équatoriale'), ER: v('Érythrée'), SZ: v('Eswatini'), ET: v('Éthiopie'), GA: m('Gabon'), GM: f('Gambie'),
  GH: m('Ghana'), GN: f('Guinée'), GW: f('Guinée-Bissau'), KE: m('Kenya'), LS: m('Lesotho'), LR: m('Liberia'),
  LY: f('Libye'), MG: bare('Madagascar'), MW: m('Malawi'), ML: m('Mali'), MR: f('Mauritanie'), MU: bare('Maurice'),
  MA: m('Maroc'), MZ: m('Mozambique'), NA: f('Namibie'), NE: m('Niger'), NG: m('Nigeria'), RW: m('Rwanda'),
  ST: bare('Sao Tomé-et-Principe'), SN: m('Sénégal'), SC: pl('Seychelles'), SL: f('Sierra Leone'), SO: f('Somalie'),
  ZA: v('Afrique du Sud'), SS: m('Soudan du Sud'), SD: m('Soudan'), TZ: f('Tanzanie'), TG: m('Togo'), TN: f('Tunisie'),
  UG: v('Ouganda'), ZM: f('Zambie'), ZW: m('Zimbabwe'),
};

/** The country's name in a language: "Senegal" / "Sénégal". */
export function countryName(iso2: string, locale: Locale): string {
  const c = countryByIso(iso2);
  if (!c) return iso2;
  return locale === 'fr' ? (COUNTRY_FR[c.iso2]?.name ?? c.name) : c.name;
}

/** "the country" with its article ("le Sénégal"); English has none ("Senegal"). */
export function countryThe(iso2: string, locale: Locale): string {
  const c = countryByIso(iso2);
  if (!c) return iso2;
  return locale === 'fr' ? (COUNTRY_FR[c.iso2]?.the ?? c.name) : c.name;
}

/** "in/to the country": "in Senegal" / "au Sénégal". English callers add their own "in" or "to", so this returns the bare name. */
export function countryIn(iso2: string, locale: Locale): string {
  const c = countryByIso(iso2);
  if (!c) return iso2;
  return locale === 'fr' ? (COUNTRY_FR[c.iso2]?.in ?? `en ${c.name}`) : c.name;
}

const CITY_FR: Record<string, FrName> = {
  cairo: { name: 'Le Caire', the: 'Le Caire', in: 'au Caire' },
  'cape-town': { name: 'Le Cap', the: 'Le Cap', in: 'au Cap' },
  alexandria: bare('Alexandrie'),
  'addis-ababa': bare('Addis-Abeba'),
  johannesburg: bare('Johannesbourg'),
};

export function cityName(slug: string, englishName: string, locale: Locale): string {
  return locale === 'fr' ? (CITY_FR[slug]?.name ?? englishName) : englishName;
}

/** "à Dakar", "au Caire"; English returns the bare name. */
export function cityIn(slug: string, englishName: string, locale: Locale): string {
  if (locale !== 'fr') return englishName;
  return CITY_FR[slug]?.in ?? `à ${englishName}`;
}

/** French names sort with French rules ("Égypte" after "Djibouti"). */
export function sortByName<T>(items: T[], name: (t: T) => string, locale: Locale): T[] {
  return [...items].sort((a, b) => name(a).localeCompare(name(b), locale));
}

/* ---------- Fields (categories) ---------- */

const CATEGORY_FR: Record<string, string> = {
  'customer-support': 'Support client',
  'software-engineering': 'Développement logiciel',
  data: 'Données',
  design: 'Design',
  product: 'Produit',
  marketing: 'Marketing',
  sales: 'Ventes',
  finance: 'Finance',
  operations: 'Opérations',
  hr: 'RH et recrutement',
  writing: 'Rédaction et traduction',
  other: 'Autres',
};

export function categoryName(slug: string, locale: Locale): string {
  if (locale === 'fr' && CATEGORY_FR[slug]) return CATEGORY_FR[slug]!;
  return CATEGORIES.find((c) => c.slug === slug)?.name ?? slug;
}

/* ---------- Numbers, dates, pay ---------- */

/** 1,234 / 1 234 */
export function formatNumber(n: number, locale: Locale): string {
  return n.toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US');
}

/** "22 Dec 2026" / "22 déc. 2026", in Lagos time unless told otherwise. */
export function formatDay(date: Date, locale: Locale, timeZone = 'Africa/Lagos'): string {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone }).format(date);
}

/** "22 December 2026" / "22 décembre 2026" */
export function formatLongDay(date: Date, locale: Locale, timeZone = 'Africa/Lagos'): string {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone }).format(date);
}

/** "14:05" */
export function formatTime(date: Date, locale: Locale, timeZone = 'Africa/Lagos'): string {
  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(date);
}

/** "3 hours ago" / "il y a 3 heures". */
export function timeAgoIn(date: Date | string, locale: Locale, now: Date = new Date()): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const s = Math.max(0, Math.round((now.getTime() - d.getTime()) / 1000));
  const fr = locale === 'fr';
  if (s < 60) return fr ? "à l'instant" : 'just now';
  const unit = (n: number, en: string, frWord: string, frPlural = `${frWord}s`) =>
    fr ? `il y a ${n} ${n === 1 ? frWord : frPlural}` : `${n} ${en}${n === 1 ? '' : 's'} ago`;
  const mins = Math.round(s / 60);
  if (mins < 60) return unit(mins, 'minute', 'minute');
  const h = Math.round(mins / 60);
  if (h < 24) return unit(h, 'hour', 'heure');
  const days = Math.round(h / 24);
  if (days < 30) return unit(days, 'day', 'jour');
  const months = Math.round(days / 30);
  return unit(months, 'month', 'mois', 'mois');
}

const SYMBOL: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', NGN: '₦', KES: 'KSh ', GHS: 'GH₵ ', ZAR: 'R ', EGP: 'E£ ' };
const PERIOD: Record<Locale, Record<string, string>> = {
  en: { HOUR: 'hour', MONTH: 'month', YEAR: 'year' },
  fr: { HOUR: 'heure', MONTH: 'mois', YEAR: 'an' },
};

/** "$4,000–$6,000 / month" / "4 000 $–6 000 $ / mois". */
export function formatSalaryIn(min: number | null, max: number | null, currency: string | null, period: string | null, locale: Locale): string {
  if (!min && !max) return locale === 'fr' ? 'Salaire non indiqué' : 'Salary not stated';
  const n = (x: number) => formatNumber(x, locale);
  const sym = (currency && SYMBOL[currency]) ?? (currency ? `${currency} ` : '');
  const money = (x: number) => (locale === 'fr' ? `${n(x)} ${sym.trim() || (currency ?? '')}`.trim() : `${sym}${n(x)}`);
  const range = min && max && min !== max ? `${money(min)}–${money(max)}` : money((min ?? max)!);
  return period ? `${range} / ${PERIOD[locale][period] ?? period.toLowerCase()}` : range;
}

export const EMPLOYMENT_LABELS: Record<Locale, Record<string, string>> = {
  en: { full_time: 'Full-time', part_time: 'Part-time', contract: 'Contract', internship: 'Internship' },
  fr: { full_time: 'Temps plein', part_time: 'Temps partiel', contract: 'Contrat', internship: 'Stage' },
};

/* ---------- "Who can apply" tags ---------- */

export type BadgeTone = 'open' | 'africa' | 'emea' | 'worldwide' | 'closed';

/** The tag's words for a tone: "Open to Senegal" / "Ouvert au Sénégal". */
export function badgeLabel(tone: BadgeTone, visitorIso2: string, locale: Locale): string {
  const fr = locale === 'fr';
  switch (tone) {
    case 'africa':
      return fr ? 'Toute l’Afrique' : 'Africa-wide';
    case 'emea':
      return fr ? 'Afrique/EMEA' : 'Africa/EMEA';
    case 'worldwide':
      return fr ? 'Monde entier' : 'Worldwide';
    case 'open':
      return fr ? `Ouvert ${countryIn(visitorIso2, 'fr')}` : `Open to ${countryName(visitorIso2, 'en')}`;
    case 'closed':
      return fr ? `Non ouvert ${countryIn(visitorIso2, 'fr')}` : `Not open to ${countryName(visitorIso2, 'en')}`;
  }
}

/** Address, language code and Open Graph locale for <html lang>, hreflang and og:locale. */
export const LOCALE_TAGS: Record<Locale, { lang: string; og: string; label: string }> = {
  en: { lang: 'en', og: 'en_GB', label: 'English' },
  fr: { lang: 'fr', og: 'fr_FR', label: 'Français' },
};
