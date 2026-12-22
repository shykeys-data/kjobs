import type { Route } from './+types/llms';
import { GUIDES, guidesFor } from '../lib/guides';
import { africaStats, indexedHubs, option } from '../lib/queries.server';
import { requestLocale } from '../lib/i18n';
import { formatNumber } from '@kjobs/shared';

/**
 * llms.txt (llmstxt.org): what Korrect Jobs is and where its main pages live.
 * /llms.txt is English and links to /fr/llms.txt, which lists the French pages.
 */
export async function loader({ request, context }: Route.LoaderArgs) {
  const origin = context.config.PUBLIC_URL;
  const [hubs, africa] = await Promise.all([indexedHubs(context.db), africaStats(context.db)]);
  if (requestLocale(request) === 'fr') return text(french(origin, hubs, africa.live));
  const lines = [
    '# Korrect Jobs',
    '',
    `> Korrect Jobs lists remote and local jobs for people who live in Africa and says on every job which African countries can apply. It currently lists ${africa.live.toLocaleString('en-US')} live remote jobs open to applicants in Africa. Applicants apply on the original posting; Korrect Jobs never charges job seekers.`,
    '',
    'Each job carries one tag: "Open to [country]" (the employer names that country), "Africa-wide", "Africa/EMEA" or "Worldwide". Jobs come from employers\' own careers pages (Greenhouse, Lever, Ashby, Workable), from employers posting directly, and from job boards whose terms allow reuse. Every job is scored for scam signs before it goes live.',
    '',
    '## Remote jobs by country',
    '',
    `- [Remote jobs open to applicants in Africa](${origin}/remote-jobs-africa): all remote jobs open to at least one African country`,
    ...hubs.map((h) => `- [Remote jobs open to applicants in ${h.name}](${origin}/remote-jobs-${h.slug})`),
    '',
    '## About the data',
    '',
    `- [Remote jobs open to Africa: live report](${origin}/remote-jobs-africa-report): hourly figures by who can apply, country, field and company (CC BY 4.0)`,
    `- [Full text for AI tools](${origin}/llms-full.txt): this list plus current figures and the guides in full`,
    `- [How we source jobs](${origin}/how-we-source-jobs): sources, how often each is checked, how "who can apply" is decided, and scam checks`,
    `- [Report a scam](${origin}/report-a-scam)`,
    '',
    '## Guides',
    '',
    ...GUIDES.map((g) => `- [${g.title}](${origin}/guides/${g.slug}): ${g.description}`),
    '',
    '## Optional',
    '',
    `- [Companies hiring](${origin}/companies)`,
    `- [Post a job for free](${origin}/post-a-job)`,
    `- [Korrect Jobs in French](${origin}/fr/llms.txt): the same pages for French-speaking Africa, at ${origin}/fr/`,
    '',
  ];
  return text(lines.join('\n'));
}

function text(body: string) {
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}

function french(origin: string, hubs: { iso2: string; slug: string }[], live: number): string {
  const fr = `${origin}/fr`;
  return [
    '# Korrect Jobs (français)',
    '',
    `> Korrect Jobs publie des emplois à distance et locaux pour les personnes qui vivent en Afrique, et indique sur chaque offre quels pays africains peuvent postuler. Il recense aujourd’hui ${formatNumber(live, 'fr')} emplois à distance en ligne ouverts aux candidats en Afrique. Les candidats postulent sur l’annonce d’origine ; Korrect Jobs ne fait jamais payer les candidats.`,
    '',
    'Chaque offre porte une étiquette : « Ouvert au [pays] » (l’employeur cite ce pays), « Toute l’Afrique », « Afrique/EMEA » ou « Monde entier ». Les offres viennent des pages carrières des employeurs (Greenhouse, Lever, Ashby, Workable), d’employeurs qui publient directement, et de sites d’emploi dont les conditions autorisent la reprise. Chaque offre est vérifiée contre les arnaques avant sa mise en ligne. Les annonces gardent la langue de l’employeur, souvent l’anglais.',
    '',
    '## Emplois à distance par pays',
    '',
    `- [Emplois à distance ouverts aux candidats en Afrique](${fr}/remote-jobs-africa)`,
    ...hubs.map((h) => `- [Emplois à distance ouverts aux candidats ${option(h.iso2, 'fr').in}](${fr}/remote-jobs-${h.slug})`),
    '',
    '## Les données',
    '',
    `- [Emplois à distance ouverts à l’Afrique : rapport en direct](${fr}/remote-jobs-africa-report) : chiffres mis à jour toutes les heures par qui peut postuler, pays, domaine et entreprise (CC BY 4.0)`,
    `- [D’où viennent nos offres](${fr}/how-we-source-jobs) : sources, rythme de consultation, règles « qui peut postuler » et vérifications anti-arnaque`,
    `- [Signaler une arnaque](${fr}/report-a-scam)`,
    '',
    '## Guides',
    '',
    ...guidesFor('fr')
      .filter((g) => g.translated)
      .map((g) => `- [${g.title}](${fr}/guides/${g.slug}) : ${g.description}`),
    '',
    '## Autres pages',
    '',
    `- [Entreprises qui recrutent](${fr}/companies)`,
    `- [English version](${origin}/llms.txt)`,
    '',
  ].join('\n');
}
