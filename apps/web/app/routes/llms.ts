import type { Route } from './+types/llms';
import { GUIDES } from '../lib/guides';
import { africaStats, indexedHubs } from '../lib/queries.server';

/** llms.txt (llmstxt.org): what Korrect Jobs is and where its main pages live. */
export async function loader({ context }: Route.LoaderArgs) {
  const origin = context.config.PUBLIC_URL;
  const [hubs, africa] = await Promise.all([indexedHubs(context.db), africaStats(context.db)]);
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
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
