import { describe, expect, it } from 'vitest';
import { explicitlyOutsideAfrica, marketInTitle, notOpenToAfrica, outsideAfricaReason, writtenInGerman } from './imports/outside-africa.js';
import { decideEligibility } from './imports/pipeline.js';
import { asksForFee, scoreScam } from './imports/scam.js';

const ENGLISH = 'You will build product features with a small team, review code and talk to customers every week. '.repeat(3);
const why = (title: string, text = ENGLISH, locationText = '') => outsideAfricaReason({ title, text, locationText });

describe('jobs not open to Africa', () => {
  it('catches the patterns moderators rejected by hand', () => {
    expect(why('Senior IT Recruiter (m/w/d)')).toBe('Advert for the German-speaking market');
    expect(why('Werkstudent Growth Associate')).toBe('Advert for the German-speaking market');
    expect(why('Illustrator:in / Grafikdesigner:in')).toBe('Advert for the German-speaking market');
    expect(why('Enterprise Solutions Engineer - Sweden')).toMatch(/sweden/);
    expect(why('Ads Quality Rater - Bulgarian (Bulgaria)')).toMatch(/bulgaria/);
    expect(why('Customer Success Manager - Nordic Speaker')).toMatch(/nordic/);
    expect(why('Systems Engineering Manager, UK Government and Defence')).toMatch(/UK/);
    expect(why('Developer Advocate (France)', 'Work from anywhere. ' + ENGLISH)).toMatch(/france/);
    expect(why('Backend Engineer', ENGLISH, 'Berlin')).toMatch(/berlin/);
    expect(why('Backend Engineer', 'You must have fluent German and English. ' + ENGLISH)).toBe('Requires fluent German');
    expect(why('Backend Engineer', 'Sehr gute Deutschkenntnisse in Wort und Schrift. ' + ENGLISH)).toBe('Requires fluent German');
    expect(why('Support', 'Business-level Dutch is required. ' + ENGLISH)).toBe('Requires fluent Dutch');
    expect(why('Engineer', 'This is a remote role within Germany. ' + ENGLISH)).toMatch(/live or can work outside Africa/);
    expect(why('Engineer', 'You need a valid EU work permit. ' + ENGLISH)).toMatch(/outside Africa/);
    expect(why('Engineer', 'Candidates must be eligible for SC clearance. ' + ENGLISH)).toMatch(/outside Africa/);
    expect(why('Engineer', 'Homeoffice innerhalb Deutschlands möglich. ' + ENGLISH)).toMatch(/outside Africa/);
  });

  it('spots adverts written in German', () => {
    const german =
      'Wir suchen dich für unser Team und bieten eine spannende Aufgabe mit flexiblen Arbeitszeiten. Du bist kommunikativ und hast Erfahrung im Kundenservice. Bei uns erwartet dich ein tolles Team, das dich unterstützt. Wir freuen uns auf deine Bewerbung.';
    expect(writtenInGerman(german)).toBe(true);
    expect(writtenInGerman(ENGLISH)).toBe(false);
    expect(why('Kundenberater', german)).toBe('Advert written in German');
  });

  it('leaves jobs that are open to Africa or only vague', () => {
    expect(why('Backend Engineer', 'We are a fully remote team, work from anywhere. ' + ENGLISH)).toBeNull();
    expect(why('Backend Engineer', 'Remote from Europe or Africa. ' + ENGLISH)).toBeNull();
    expect(why('Backend Engineer', 'German is a plus. ' + ENGLISH)).toBeNull();
    expect(why('Backend Engineer', 'Fluent German would be a bonus. ' + ENGLISH)).toBeNull();
    expect(why('Data Analyst', 'Native French speaker required. ' + ENGLISH, 'Lagos, Nigeria')).toBeNull();
    expect(why('Sales Lead (Nigeria)')).toBeNull();
    expect(why('Support Engineer - EMEA')).toBeNull();
    expect(why('Backend Engineer', ENGLISH, 'Berlin or Nairobi')).toBeNull();
    expect(why('Head office in Berlin, hiring worldwide', 'Work from anywhere in the world. ' + ENGLISH, 'Berlin')).toBeNull();
    expect(why('Join us as a Product Designer')).toBeNull();
  });

  it('catches explicit limits found on live jobs, whatever the source label says', () => {
    const cases: [string, string][] = [
      ['Commercial Account Manager', 'This role is open to candidates based in Ireland or the United Kingdom only.'],
      ['Customer Service Agent', 'DO NOT APPLY IF YOU ARE NOT CURRENTLY LIVING IN THE UNITED STATES OF AMERICA.'],
      ['Full Stack Engineer', 'We are open to candidates based anywhere within Poland, Spain and Romania.'],
      ['AI Safety Evaluator', 'Must currently reside in Mexico.'],
      ['Vulnerability Researcher', 'Remote · France / Europe · Full-time'],
      ['Senior Director Analyst (Remote: Europe)', ENGLISH],
    ];
    for (const [title, text] of cases) expect(explicitlyOutsideAfrica({ title, text }), text).not.toBeNull();
    const open = [
      "If you're not based in London, that's fine.",
      'You will build payments for people in Europe.',
      'This role requires you to be based within the EMEA region.',
      'We are open to candidates based in Europe or Africa.',
      'Remote (Kenya or UK).',
      'Fully remote (UAE is a plus)',
    ];
    for (const text of open) expect(explicitlyOutsideAfrica({ title: 'Engineer', text }), text).toBeNull();
    const raw = { externalId: '1', title: 'Account Manager', companyName: 'X', descriptionHtml: '', applyUrl: null, sourceUrl: null, locationText: 'EMEA Remote', workplace: 'REMOTE' as const, postedAt: new Date() };
    expect(decideEligibility(raw, ENGLISH).eligibility).toBe('EMEA');
    expect(decideEligibility(raw, cases[0]![1]).eligibility).toBe('NOT_AFRICA');
  });

  it('treats the location as a head office when the advert hires worldwide', () => {
    expect(why('C++ Developer', ENGLISH + "We're open to hiring in just about every country in the world!", 'Romania')).toBeNull();
    expect(why('C++ Developer', ENGLISH, 'Romania')).toMatch(/romania/);
    expect(why('API Engineer', 'We believe you can do your best work from anywhere. ' + ENGLISH, 'Remote, AMER')).not.toBeNull();
  });

  it('stays fast on adverts with huge gaps', () => {
    const started = performance.now();
    for (const gap of [' ', '\n', '\u00a0', ' \n']) why('Engineer', 'remote' + gap.repeat(20_000) + 'x');
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it('keeps these imports out of the queue', () => {
    const raw = { externalId: '1', title: 'Account Manager (m/w/d)', companyName: 'X', descriptionHtml: '', applyUrl: null, sourceUrl: null, locationText: '', workplace: 'REMOTE' as const, postedAt: new Date() };
    expect(decideEligibility(raw, ENGLISH).eligibility).toBe('NOT_AFRICA');
    expect(decideEligibility({ ...raw, title: 'Account Manager' }, ENGLISH).eligibility).toBe('UNCLEAR');
  });
});

describe('fee rule', () => {
  it('ignores employers saying they never charge fees, and scam warnings', () => {
    expect(asksForFee('M-KOPA never charges recruitment, processing or interview fees.')).toBe(false);
    expect(asksForFee('Please note M-KOPA does not ask for processing fees at any stage.')).toBe(false);
    expect(asksForFee('There are no application fees.')).toBe(false);
    expect(asksForFee('Beware of fraudsters asking for a registration fee in our name.')).toBe(false);
    expect(asksForFee('Any request for processing fees is a scam; report it.')).toBe(false);
    expect(asksForFee('The application fee is waived.')).toBe(false);
  });
  it('still flags real fee requests', () => {
    expect(asksForFee('Pay a registration fee of N5,000 to start.')).toBe(true);
    expect(asksForFee('There is a small processing fee, no refunds.')).toBe(true);
    expect(asksForFee('We do not have offices. Send money for your training kit.')).toBe(true);
    const mkopa = scoreScam({ title: 'Sales Agent', text: `${ENGLISH} M-KOPA never charges recruitment, processing or interview fees.`, companyName: 'M-KOPA', trusted: true });
    expect(mkopa.reasons.map((r) => r.code)).not.toContain('fee_requested');
  });
});

describe('where the advert says the person will be', () => {
  it('reads plain statements of a place outside Africa (AdSense audit, 1 Jan 2027)', () => {
    for (const text of [
      "Support 500+ people across many countries. You'll be based in the UK, covering EMEA directly and working with teammates in the Americas.",
      'You’ll be based in London three days a week.'.replace('’', "'"),
      'Ad hoc Microsoft Trainer. Location: UK/EU Region - Fully Remote. Engagement: Freelance',
      'This role is based in Berlin and reports to the CTO.',
    ]) expect(explicitlyOutsideAfrica({ title: 'People Programs Specialist', text }), text).not.toBeNull();
  });

  it('leaves company addresses, African places and remote options alone', () => {
    for (const text of [
      'We are based in London and hire across Africa.',
      'Our headquarters are located in the United States.',
      "You'll be based in Nairobi, covering the UK market.",
      'This role is based in London or remote anywhere in the world.',
      'Location: Remote (EMEA). Our office is in Paris.',
      'Location: London, Lagos or Cape Town.',
      'The team is remote, with a preference for candidates located in London or other major European financial centres.',
      'You will work with clients based in the US.',
    ]) expect(explicitlyOutsideAfrica({ title: 'Engineer', text }), text).toBeNull();
  });

  it('spots a market outside Africa in the title', () => {
    const cases: [string, string | null][] = [
      ['Account Executive - UK/Europe', 'europe'],
      ['Agentic AI Platform Senior Account Manager, DACH', 'dach'],
      ['Product Manager, Global Stocks (APAC)', 'apac'],
      ['Head of Compliance & MLRO (UAE)', 'uae'],
      ['Project Manager - India', 'india'],
      ['Senior Account Executive - UK&I (Remote)', 'UK'],
      ['IoT Solutions Architecture Manager (Americas only)', 'americas'],
      ['Renewals Sales Manager, Americas', 'americas'],
      ['Country Manager, Latin America', 'latin america'],
      ['HR Generalist - Americas and EMEA', null],
      ['Junior Team Lead (AV) - EMEA market', null],
      ['Sales Lead, Europe and Africa', null],
      ['Backend Engineer (Nigeria)', null],
      ['Help us build payments', null],
      ['Essential Services Manager', null],
      ['Graduate Software Engineer, Open Source and Linux', null],
    ];
    for (const [title, want] of cases) expect(marketInTitle(title), title).toBe(want);
  });

  it('applies one rule to every job (owner: jobs not open to Africans have to go)', () => {
    const check = (title: string, eligibility: 'WORLDWIDE' | 'EMEA' | 'AFRICA' | 'COUNTRIES', locationText: string, text = ENGLISH, source?: string) => notOpenToAfrica({ title, locationText, text, source }, eligibility);
    // Live on 1 Jan 2027 and not open to Africa.
    expect(check('Product Counsel, Tokenization & Digital Assets', 'WORLDWIDE', 'Remote - Americas | Global Anywhere; Remote - United States')).toContain('americas');
    expect(check('Non-Financial Regulatory Reporting Manager', 'WORLDWIDE', 'Global - Remote North America | Global Anywhere')).toContain('north america');
    expect(check('IT Operations Specialist', 'EMEA', 'Remote - North America, Remote - Europe | Remote - EMEA; European Union')).not.toBeNull();
    expect(check('Staff Software Engineer - Corporate Actions', 'WORLDWIDE', 'Remote - North America and Europe | Remote - Global (Eastern Time Zone)')).not.toBeNull();
    expect(check('Account Executive (ASEAN)', 'WORLDWIDE', 'Remote, Global')).toContain('asean');
    expect(check('Account Executive (German-Speaking)', 'EMEA', 'Remote, EMEA; Europe')).toContain('german');
    expect(check('Platform Engineer - Database', 'EMEA', 'Remote, EMEA', `${ENGLISH}\nLocated in EU region\nPostgres`)).not.toBeNull();
    expect(check('Agentic AI Platform Senior Account Manager, DACH', 'AFRICA', '148 countries')).toContain('dach');
    expect(check('Creative Director', 'WORLDWIDE', 'Worldwide', ENGLISH, 'remoteok')).toContain('job board');
    // Live and open to Africa.
    expect(check('Content Orchestrator', 'WORLDWIDE', '', `${ENGLISH} You can work from anywhere.`, 'remoteok')).toBeNull();
    expect(check('Creative Director', 'WORLDWIDE', 'Worldwide', ENGLISH, 'remotive')).toBeNull();
    expect(check('Payroll Specialist (France)', 'EMEA', 'EMEA; Hungary; Portugal; Morocco', `${ENGLISH} This role requires you to be based within the EMEA region.`)).toBeNull();
    expect(check('Tax Senior Associate', 'EMEA', 'Home based - EMEA | Home Based - EMEA; London, Greater London, England, United Kingdom')).toBeNull();
    expect(check('Internal Auditor', 'EMEA', 'Home Based - Americas; Home based - EMEA; Office Based - London, UK | Home Based - Americas')).toBeNull();
    expect(check('Product Manager - Trading API', 'WORLDWIDE', 'Remote - Global Anywhere | Global Anywhere')).toBeNull();
    expect(check('Lead Partner Marketing Manager', 'WORLDWIDE', 'Global; Ireland; Portugal; United Kingdom; Spain; Brazil')).toBeNull();
    expect(check('Incident Operations Commander - EMEA', 'EMEA', 'Remote - EMEA | Remote - United States')).toBeNull();
    expect(check('Sales Lead - UK clients', 'COUNTRIES', 'Lagos, Nigeria')).toBeNull();
  });
});
