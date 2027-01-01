import { AFRICAN_COUNTRIES, type Eligibility } from '@kjobs/shared';

/**
 * Signs that a job is not open to someone living in Africa, even when its location field is empty
 * or says "remote". Used on imports (the job never reaches the queue) and by the auto-check on jobs
 * already waiting. Each check returns a short reason that moderators see in the audit note.
 *
 * Built from the 45 imports moderators rejected by hand on 30 Dec 2026: mostly Arbeitnow adverts for
 * the German market ("(m/w/d)", written in German, "fließend Deutsch"), plus roles tied to one
 * European country in the title ("Solutions Engineer | Sweden") or to a residence or work permit.
 */

function norm(s: string): string {
  // Long runs of spaces are squeezed first: several patterns below allow optional spaces in a row,
  // and on a 20,000-space gap they would otherwise take minutes.
  return s
    .replace(/[^\S\n]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/** Countries, regions and big cities outside Africa that show up in job titles and location fields. */
const NON_AFRICAN_PLACES = [
  // Europe
  'germany', 'deutschland', 'austria', 'osterreich', 'switzerland', 'schweiz', 'suisse', 'netherlands', 'nederland', 'holland',
  'belgium', 'belgie', 'belgique', 'luxembourg', 'france', 'spain', 'espana', 'portugal', 'italy', 'italia', 'ireland',
  'united kingdom', 'england', 'scotland', 'wales', 'great britain', 'sweden', 'sverige', 'norway', 'norge', 'denmark',
  'danmark', 'finland', 'suomi', 'iceland', 'poland', 'polska', 'czechia', 'czech republic', 'slovakia', 'hungary', 'romania',
  'bulgaria', 'greece', 'croatia', 'slovenia', 'serbia', 'estonia', 'latvia', 'lithuania', 'ukraine', 'turkey', 'turkiye',
  'cyprus', 'malta', 'nordics', 'nordic', 'scandinavia', 'dach', 'benelux', 'europe',
  // Americas, Asia, Oceania
  'united states', 'canada', 'mexico', 'brazil', 'argentina', 'chile', 'colombia', 'peru', 'latam', 'americas', 'latin america', 'south america', 'central america',
  'north america', 'india', 'pakistan', 'bangladesh', 'philippines', 'indonesia', 'vietnam', 'thailand', 'malaysia',
  'singapore', 'japan', 'korea', 'south korea', 'china', 'hong kong', 'taiwan', 'israel', 'uae', 'saudi arabia', 'qatar',
  'australia', 'new zealand', 'oceania', 'anz', 'apac', 'asia', 'asia pacific', 'asean', 'southeast asia', 'south east asia',
  // Cities
  'berlin', 'munich', 'munchen', 'hamburg', 'frankfurt', 'cologne', 'koln', 'stuttgart', 'dusseldorf', 'leipzig', 'dresden',
  'hannover', 'nuremberg', 'nurnberg', 'bremen', 'essen', 'dortmund', 'karlsruhe', 'mannheim', 'bonn', 'vienna', 'wien',
  'graz', 'zurich', 'geneva', 'geneve', 'basel', 'bern', 'amsterdam', 'rotterdam', 'utrecht', 'eindhoven', 'the hague',
  'brussels', 'antwerp', 'paris', 'lyon', 'madrid', 'barcelona', 'lisbon', 'porto', 'milan', 'rome', 'dublin', 'london',
  'manchester', 'edinburgh', 'stockholm', 'gothenburg', 'oslo', 'copenhagen', 'helsinki', 'warsaw', 'krakow', 'prague',
  'budapest', 'bucharest', 'sofia', 'athens', 'tallinn', 'riga', 'vilnius', 'kyiv', 'istanbul', 'new york', 'san francisco',
  'seattle', 'austin', 'boston', 'chicago', 'los angeles', 'toronto', 'vancouver', 'montreal', 'sydney', 'melbourne',
  'bangalore', 'bengaluru', 'tokyo', 'dubai', 'tel aviv',
];
/** Short codes only count in capitals, so "Join us" is not the United States. */
const PLACE_CODE_RE = /(^|[^A-Za-z])(US|USA|UK|EU|EEA|UAE|AMER)(?![A-Za-z])/;
const PLACE_RE = new RegExp(`(^|[^a-z])(${NON_AFRICAN_PLACES.map((p) => p.replace(/ /g, '\\s+')).join('|')})(?![a-z])`);

/** African country names and the words that make a place list include Africa. */
const AFRICA_WORDS_RE = new RegExp(
  `(^|[^a-z])(africa|african|emea|worldwide|world wide|anywhere|global|${AFRICAN_COUNTRIES.map((c) => norm(c.name).replace(/ /g, '\\s+')).join('|')}|lagos|nairobi|accra|cairo|johannesburg|cape town|kigali|kampala)(?![a-z])`,
);

/** Words that name Africa itself, for "Remote from Europe or Africa". "Anywhere" doesn't count here. */
const AFRICA_NAMED_RE = new RegExp(
  `(^|[^a-z])(africa|african|emea|lagos|nairobi|accra|cairo|johannesburg|cape town|kigali|kampala|${AFRICAN_COUNTRIES.map((c) => norm(c.name).replace(/ /g, '\\s+')).join('|')})(?![a-z])`,
);

/** "Must live in Germany", "EU work permit", "remote within the Netherlands", "SC clearance". */
const COUNTRY_GROUP =
  '(the\\s+)?(us|u\\.s\\.|usa|united states|uk|united kingdom|great britain|canada|eu|european union|europe|eea|schengen|australia|india|germany|austria|switzerland|netherlands|belgium|france|spain|portugal|italy|ireland|sweden|norway|denmark|finland|poland|czechia|romania|bulgaria|nordics|scandinavia|dach|benelux|baltics)';
const RESIDENCE_RES = [
  new RegExp(`\\b(must|need to|needs to|required to|have to|should)\\s+(be\\s+)?(based|located|living|live|reside|residing|resident)\\s+(in|within)\\s+${COUNTRY_GROUP}\\b`),
  new RegExp(`\\b(based|located|living|residing|resident)\\s+(in|within)\\s+${COUNTRY_GROUP}\\s+(only|is required|is a must|required)\\b`),
  new RegExp(`\\b(remote|remotely|work from home|home office)\\s*(role|position|job|work|opportunity)?\\s*(\\(|-|–|,)?\\s*(only\\s+)?(based\\s+)?(in|within|across|from)\\s+${COUNTRY_GROUP}\\b`),
  new RegExp(`\\b(remote|anywhere)\\s*(\\(|-|–)\\s*${COUNTRY_GROUP}\\s*\\)?\\s*(only)?\\b(?!\\s*(or|and|\\/)\\s)`),
  /\b(us|u\.s\.|usa|uk|eu|canadian|american|british|german|swiss)\s+(citizens?|citizenship|residents?|residency)\s+(only|is required|required)\b/,
  /\bonly\s+(open|available)\s+to\s+(candidates|applicants|residents|people)\s+(in|of|from|based in|living in)\s+(the\s+)?(us|usa|united states|uk|united kingdom|canada|europe|eu|germany)\b/,
  /\b(authori[sz]ed|eligible|permit(ted)?|right)\s+to\s+work\s+in\s+(the\s+)?(us|usa|united states|uk|united kingdom|canada|eu|european union|europe|eea|germany|netherlands|switzerland|australia)\b/,
  /\b(valid\s+)?(eu|uk|us|german|swiss|schengen)\s+(work\s+)?(permit|visa|work authori[sz]ation)\b/,
  /\b(sc|dv|nv1|nv2|top secret|security)\s+clearance\b|\beligible\s+for\s+(sc|dv)\b|\bus\s+person\b/,
  // German
  /\b(wohnsitz|wohnort)\s+in\s+(deutschland|osterreich|der\s+schweiz|der\s+eu)\b|\bin\s+deutschland\s+(ansassig|wohnhaft)\b|\bdeutschlandweit\b|\b(remote|homeoffice|home-office)\s+(innerhalb|in)\s+(deutschlands?|osterreichs?|der\s+schweiz)\b|\barbeitserlaubnis\b/,
];

/**
 * The advert says it hires worldwide, so a country in the location field is only the head office.
 * "Hiring in just about every country in the world" (Teramind, listed under Bulgaria and Romania).
 */
const OPEN_WORLDWIDE_RE =
  /\b(hir(e|es|ing)|recruit(s|ing)?|open to|applicants|candidates)\b[^.\n]{0,40}\b(every|any|all)\s+countr(y|ies)\b|\b(role|position|job)\b[^.\n]{0,40}\b(executed|performed|done|filled|remote)\s+(from anywhere|globally|worldwide)\b(?!\s+(in|within|between|across)\b)/;

/**
 * Limits so explicit that they win even when the source labels the job EMEA, "Africa" or worldwide:
 * "open to candidates based in Ireland or the United Kingdom only", "must currently reside in Mexico",
 * "do not apply if you are not currently living in the United States", "Remote · France / Europe".
 */
const PLACE_ALT = NON_AFRICAN_PLACES.map((p) => p.replace(/ /g, '\\s+')).join('|');
const PLACE_OR_CODE = `(the\\s+)?(${PLACE_ALT}|us|usa|uk|eu|eea)`;
const EXPLICIT_RES = [
  new RegExp(`\\b(must|required to|need to|needs to)\\s+(currently\\s+|already\\s+)?(be\\s+)?(physically\\s+|currently\\s+)?(based|located|living|live|reside|residing|resident)\\s+(in|within)\\s+${PLACE_OR_CODE}(?![a-z])`),
  new RegExp(`\\b(do not|don'?t|cannot|can'?t)\\s+(apply|be considered|be accepted)\\b[^.\\n]{0,40}\\bnot\\s+(currently\\s+)?(based|located|living|residing)\\s+in\\s+${PLACE_OR_CODE}(?![a-z])`),
  new RegExp(`\\b(open to|accept(ing)?|consider(ing)?)\\s+(only\\s+)?(candidates|applicants|people|residents)\\s+(currently\\s+)?(based|located|living|residing)?\\s*(anywhere\\s+)?(in|within|from)\\s+${PLACE_OR_CODE}(?![a-z])`),
  new RegExp(`\\bremote\\s*[·•:(]\\s*${PLACE_OR_CODE}(?![a-z])`),
];

/**
 * Plain statements of where the person will be: "You'll be based in the UK", "This role is based in
 * Berlin", "Location: UK/EU Region". Each is ignored when remote or worldwide work is offered beside it.
 */
const STATED_RES = [
  new RegExp(`\\b(you'?ll|you will|you'?d|you would|you are|you're|(this|the)\\s+(role|position|job)\\s+(is|will be))\\s+(be\\s+)?(based|located)\\s+(in|out of)\\s+${PLACE_OR_CODE}(?![a-z])`),
  new RegExp(`(?:^|\\n|[.;|]\\s|\\s)(job\\s+)?location\\s*:\\s*${PLACE_OR_CODE}(?![a-z])`),
  // A requirement on its own line: "Located in EU region". "Based in Berlin, we build..." is the company talking.
  new RegExp(`(?:^|\\n)\\W*(located|based|residing|living|resident)\\s+(in|within)\\s+${PLACE_OR_CODE}(\\s+(region|area|time\\s?zones?|only))?\\s*(?=[.;]?\\s*(\\n|$))`),
];
const OFFERS_REMOTE_RE = /\b(or|and\/or)\s+(fully\s+)?(remote|remotely)\b|\banywhere\b|\bworldwide\b|\bglobal(ly)?\b/;

function statedElsewhere(text: string): boolean {
  for (const re of STATED_RES) {
    for (const m of text.matchAll(new RegExp(re.source, 'g'))) {
      // Stop where the sentence turns to the job's territory: "based in the UK, covering EMEA".
      const near = m[0] + text.slice(m.index! + m[0].length, m.index! + m[0].length + 80).split(/[.;\n]|\b(?:covering|supporting|serving|reporting|working)\b/)[0]!;
      if (!OFFERS_REMOTE_RE.test(near) && !AFRICA_NAMED_RE.test(near)) return true;
    }
  }
  return false;
}

/**
 * A place outside Africa in the title: "Account Executive - UK/Europe", "Senior Account Manager, DACH".
 * Null when the title also names Africa or EMEA.
 */
export function marketInTitle(title: string): string | null {
  const t = norm(title);
  if (AFRICA_NAMED_RE.test(t) || /\b(worldwide|anywhere)\b/.test(t)) return null;
  const place = t.match(PLACE_RE)?.[2] ?? title.match(PLACE_CODE_RE)?.[2];
  return place ? place.replace(/\s+/g, ' ') : null;
}

function explicitLimit(text: string): boolean {
  if (statedElsewhere(text)) return true;
  for (const re of EXPLICIT_RES) {
    for (const m of text.matchAll(new RegExp(re.source, 'g'))) {
      const end = m.index! + m[0].length;
      // "Fully remote (UAE is a plus)" is a wish, not a limit.
      if (/^\s*(is|are|would be)?\s*(a\s+)?(big\s+)?(plus|bonus|preferred|nice to have)\b/.test(text.slice(end, end + 40))) continue;
      if (!AFRICA_NAMED_RE.test(text.slice(m.index!, end + 80))) return true;
    }
  }
  return false;
}

/**
 * The strict half of the check, for jobs a source says are open to EMEA or Africa: only an explicit
 * limit in the advert or a "(Remote: Europe)" in the title counts.
 */
export function explicitlyOutsideAfrica(job: { title: string; text: string }): string | null {
  return explicitLimit(`${norm(job.title)}\n${norm(job.text)}`) ? 'Limited to people who live outside Africa' : null;
}

/** Languages rarely spoken in Africa. French, Portuguese, Arabic, Spanish, Swahili and the like are left out on purpose. */
const LANGS =
  '(german|deutsch|dutch|flemish|swedish|norwegian|danish|finnish|icelandic|italian|polish|czech|slovak|hungarian|romanian|bulgarian|greek|croatian|serbian|slovenian|estonian|latvian|lithuanian|ukrainian|russian|turkish|hebrew|japanese|korean|mandarin|cantonese|chinese|vietnamese|thai|indonesian|nordic language|scandinavian language)';
const LANG_RES = [
  new RegExp(`\\b(fluent|fluency|native|mother[- ]tongue|proficient|proficiency|business[- ]level|business[- ]fluent|full professional|excellent|very good|strong|advanced|perfect|good)\\s+(command\\s+of\\s+|knowledge\\s+of\\s+|skills\\s+in\\s+|level\\s+of\\s+|in\\s+)?(written\\s+and\\s+(spoken|verbal)\\s+|spoken\\s+and\\s+written\\s+|verbal\\s+and\\s+written\\s+)?${LANGS}\\b`),
  new RegExp(`\\b${LANGS}\\s+(and\\s+english\\s+)?(is\\s+)?(\\(?\\s*(c1|c2|b2)\\b|speaker|speaking|native|fluency|is\\s+(a\\s+)?(must|required|essential|mandatory)|required|mandatory|essential)`),
  new RegExp(`\\b(speak|speaks|write|writes)\\s+(fluent\\s+)?${LANGS}\\b`),
  // German wording
  /\b(fliessend(e|en)?|verhandlungssicher(e|en)?|sehr\s+gute|gute|exzellente)\s+(deutsch|deutschkenntnisse|englisch-\s+und\s+deutschkenntnisse)\b|\bdeutschkenntnisse\b|\bdeutsch\s*\(?\s*(c1|c2|b2|muttersprache|fliessend|verhandlungssicher)/,
];
const NICE_TO_HAVE_RE = /\b(plus|nice to have|nice-to-have|advantage|advantageous|bonus|desirable|preferred|wunschenswert|von vorteil)\b/;

/** Common German words. An advert full of them is written for German speakers. */
const GERMAN_WORDS = new Set(
  'und der die das wir sie ist mit fur auf ein eine einen einem nicht zu von bei als auch werden sind oder unser unsere unseren ihre ihr dich du dein deine deinen uns im zum zur wird haben hast bist dass sowie uber nach aus durch kenntnisse erfahrung aufgaben bewerbung'.split(' '),
);

export function writtenInGerman(text: string): boolean {
  const words = norm(text).match(/[a-z]+/g) ?? [];
  if (words.length < 30) return false;
  let hits = 0;
  for (const w of words) if (GERMAN_WORDS.has(w)) hits++;
  return hits / words.length > 0.12;
}

function requiredLanguage(text: string): string | null {
  for (const re of LANG_RES) {
    const g = new RegExp(re.source, 'g');
    for (const m of text.matchAll(g)) {
      const after = text.slice(m.index! + m[0].length, m.index! + m[0].length + 60);
      const before = text.slice(Math.max(0, m.index! - 40), m.index!);
      if (NICE_TO_HAVE_RE.test(after) || /\b(plus|bonus|ideally|optionally)\b[^.]*$/.test(before)) continue;
      const lang = m[0].match(new RegExp(LANGS))?.[0] ?? 'german';
      return lang === 'deutsch' || lang.startsWith('deutsch') ? 'german' : lang;
    }
  }
  return null;
}

/**
 * Why a job is not open to applicants in Africa, or null if nothing says so.
 * Only clear signs count: a job that is merely vague stays in the queue for a person.
 */
export function outsideAfricaReason(job: { title: string; locationText?: string | null; text: string }): string | null {
  const title = norm(job.title);
  const location = norm(job.locationText ?? '');
  const text = norm(job.text);

  if (explicitLimit(`${title}\n${text}`)) return 'Limited to people who live outside Africa';
  for (const re of RESIDENCE_RES) {
    for (const m of text.matchAll(new RegExp(re.source, 'g'))) {
      // "Remote from Europe or Africa" is still open to Africa.
      const around = text.slice(m.index!, m.index! + m[0].length + 80);
      if (!AFRICA_NAMED_RE.test(around)) return 'Limited to people who live or can work outside Africa';
    }
  }

  // German job-ad gender marker "(m/w/d)", "(w/m/d)", "(m/f/d)", "(m/f/x)", or a German working-student post.
  if (/\(\s*[mwfdx]\s*\/\s*[mwfdx]\s*(\/\s*[mwfdx]|\/\s*div)?\s*\)|\bwerkstudent|\b[a-z]+:in(nen)?\b/.test(title)) return 'Advert for the German-speaking market';

  if (writtenInGerman(`${job.title}\n${job.text}`)) return 'Advert written in German';

  const lang = requiredLanguage(text);
  if (lang) return `Requires fluent ${lang[0]!.toUpperCase()}${lang.slice(1)}`;

  // A place outside Africa in the title ("Solutions Engineer | Sweden") or as the only location ("Berlin"),
  // unless Africa, EMEA, "worldwide" or an African country is also named.
  // A country in the title ("Developer Advocate (France)") wins over a general "work from anywhere" line;
  // a city in the location field may just be the head office, so a worldwide line in the advert keeps the job.
  const titleOrLocation = `${title} | ${location}`;
  if (!AFRICA_WORDS_RE.test(titleOrLocation)) {
    const inTitle = title.match(PLACE_RE)?.[2] ?? job.title.match(PLACE_CODE_RE)?.[2];
    if (inTitle) return `Tied to a place outside Africa (${inTitle.replace(/\s+/g, ' ')})`;
    const inLocation = location.match(PLACE_RE)?.[2] ?? (job.locationText ?? '').match(PLACE_CODE_RE)?.[2];
    if (inLocation && !OPEN_WORLDWIDE_RE.test(text) && !/\b(worldwide|(?<!use )anywhere in the world|(?<!best )(?<!great )work from anywhere)\b/.test(text.slice(0, 1500))) {
      return `Tied to a place outside Africa (${inLocation.replace(/\s+/g, ' ')})`;
    }
  }
  return null;
}

/** The advert says it takes anyone: proof of a "worldwide" label. */
export const STRONG_WORLDWIDE_RE =
  /\b((?<!best )(?<!great )work from anywhere|(?<!use )anywhere in the world|remote[- ]?(?:first)?,?\s*(?:worldwide|anywhere)|open to (?:candidates|applicants|people|talent) (?:worldwide|globally|from (?:any|all) countr(?:y|ies)|anywhere)|hire (?:from )?anywhere|we hire globally|fully remote,?\s*(?:worldwide|globally))\b/i;
/** The advert says people in Africa can take it. */
export const STRONG_AFRICA_RE = /\b(anywhere in africa|remote[^.\n]{0,25}\bafrica\b|open to (?:candidates|applicants)[^.\n]{0,40}\bafrica\b|based (?:anywhere )?in africa)\b/i;

/** "This role requires you to be based within the EMEA region": the place in the title is the market, not the home. */
const OPEN_REGION_RE =
  /(?<!customers )(?<!clients )(?<!teams )(?<!partners )\b(based|located|live|living|reside|residing|remote|remotely|home[- ]based)\s+(anywhere\s+)?(in|within|across|from)\s+(the\s+)?(emea|africa)\b/;

/**
 * The main location names only places outside Africa. Greenhouse adds office tags after " | ", and
 * Alpaca tags "Remote - Americas" jobs with every region it has an office for, EMEA included.
 */
function mainLocationElsewhere(locationText: string): string | null {
  const raw = (locationText.split(' | ')[0] ?? '').replace(/^\s*global\s*[-–]\s*(?=remote\b)/i, '');
  const main = norm(raw);
  if (AFRICA_WORDS_RE.test(main)) return null;
  const place = main.match(PLACE_RE)?.[2] ?? raw.match(PLACE_CODE_RE)?.[2];
  return place ? place.replace(/\s+/g, ' ') : null;
}

const TITLE_LANGUAGE_RE = new RegExp(`\\b${LANGS}[- ](speaking|speakers?|language)\\b|\\(\\s*${LANGS}\\s*\\)`);

/**
 * Bump this when the location rules change: the worker then rechecks every live job once, so a job
 * that no longer passes leaves the site at once instead of at its source's next import.
 */
export const LOCATION_RULES_VERSION = 2;
/** Approvals older than the current rules don't outrank them. A moderator can still reopen a job after this. */
export const LOCATION_RULES_SINCE = new Date('2027-01-01T13:40:00Z');

/** Sources whose "worldwide" label is often only a missing location, so the advert itself has to say it. */
export const UNPROVEN_WORLDWIDE_SOURCES: readonly string[] = ['remoteok'];

/**
 * The whole rule in one place, for imports, the moderation queue and the recheck of live jobs.
 * Owner, 1 Jan 2027: "all jobs that aren't open to Africans have to go".
 * Returns why the job is not open to people in Africa, or null. A job that names African countries passes.
 */
export function notOpenToAfrica(job: { title: string; locationText?: string | null; text: string; source?: string }, eligibility: Eligibility): string | null {
  if (eligibility === 'COUNTRIES' || eligibility === 'NOT_AFRICA') return null;
  const broad = eligibility === 'WORLDWIDE' || eligibility === 'UNCLEAR';
  const stated = broad ? outsideAfricaReason(job) : explicitlyOutsideAfrica(job);
  if (stated) return stated;
  const main = mainLocationElsewhere(job.locationText ?? '');
  if (main) return `Main location is outside Africa (${main})`;
  const lang = norm(job.title).match(TITLE_LANGUAGE_RE);
  if (lang) return `Title asks for a language speaker (${lang[1] ?? lang[3]})`;
  const market = marketInTitle(job.title);
  if (market && !OPEN_REGION_RE.test(norm(job.text))) return `Title names a place outside Africa (${market})`;
  if (eligibility === 'WORLDWIDE' && job.source && UNPROVEN_WORLDWIDE_SOURCES.includes(job.source) && !STRONG_WORLDWIDE_RE.test(job.text) && !STRONG_AFRICA_RE.test(job.text)) {
    return 'The job board says worldwide, but the advert does not';
  }
  return null;
}
