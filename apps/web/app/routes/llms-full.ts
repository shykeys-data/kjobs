import type { Route } from './+types/llms-full';
import { GUIDES } from '../lib/guides';
import { africaReport, listedHubs } from '../lib/queries.server';

/** llms-full.txt: everything an AI tool needs to describe and cite Korrect Jobs, in one plain file. */
export async function loader({ context }: Route.LoaderArgs) {
  const origin = context.config.PUBLIC_URL;
  const [r, hubs] = await Promise.all([africaReport(context.db), listedHubs(context.db)]);
  const day = r.updatedAt.slice(0, 10);
  const pct = (n: number) => (r.live ? Math.round((n / r.live) * 100) : 0);
  const fmt = (n: number) => n.toLocaleString('en-US');
  const lines = [
    '# Korrect Jobs',
    '',
    '> Korrect Jobs (korrectjobs.com) is a job board for people who live in Africa. It lists remote jobs and local jobs, and every job says which African countries can apply. Applicants apply on the original posting. Korrect Jobs never charges job seekers.',
    '',
    '## What makes it different',
    '',
    '- Every job carries one tag: "Open to [country]" (the employer names that country), "Africa-wide", "Africa/EMEA" or "Worldwide".',
    '- Every job shows its source. Jobs come from employers\' careers pages (Greenhouse, Lever, Ashby, Workable), employers posting directly, and job boards whose terms allow reuse.',
    '- Jobs are checked for scam signs, such as fees asked of applicants, before they go live. Visitors can report a job in two taps.',
    '- Jobs close when the source removes them. Jobs from job boards also close after 30 days, and jobs from careers pages after six months.',
    '',
    `## Current figures (${day}, source: ${origin}/remote-jobs-africa-report)`,
    '',
    `- Live remote jobs open to people in Africa: ${fmt(r.live)}`,
    `- Open worldwide: ${pct(r.worldwide)}%; open to all of Africa: ${pct(r.africaWide)}%; Africa/EMEA: ${pct(r.emea)}%; named African countries only: ${pct(r.namedCountries)}%`,
    `- Added in the last 7 days: ${fmt(r.newWeek)}; last 30 days: ${fmt(r.newMonth)}`,
    `- State a salary: ${pct(r.withSalary)}%; pay in US dollars: ${pct(r.usd)}%`,
    `- From employers directly: ${pct(r.fromEmployers)}%`,
    `- Largest fields: ${r.categories.filter((c) => c.slug !== 'other').slice(0, 5).map((c) => `${c.name} (${fmt(c.n)})`).join(', ')}`,
    `- Remote jobs open per country: ${r.countries.slice(0, 10).map((c) => `${c.name} ${fmt(c.n)}`).join('; ')}`,
    '',
    'The figures may be quoted under CC BY 4.0 with credit to "Korrect Jobs (korrectjobs.com)".',
    '',
    '## Main pages',
    '',
    `- [Remote jobs open to applicants in Africa](${origin}/remote-jobs-africa)`,
    ...hubs.map((h) => `- [Remote jobs open to applicants in ${h.name}](${origin}/remote-jobs-${h.slug})`),
    `- [Search all jobs](${origin}/jobs)`,
    `- [Companies hiring](${origin}/companies)`,
    `- [How we source jobs](${origin}/how-we-source-jobs)`,
    `- [Post a job for free](${origin}/post-a-job)`,
    `- [Job alerts by email](${origin}/#alerts)`,
    '',
    '## Guides',
    '',
    ...GUIDES.flatMap((g) => [
      `### ${g.title}`,
      '',
      `${origin}/guides/${g.slug} (by ${g.author}, Korrect Jobs team, updated ${g.updated})`,
      '',
      ...g.sections.flatMap((s) => [`#### ${s.heading}`, '', ...s.paragraphs, ...(s.list ?? []).map((li) => `- ${li}`), '']),
    ]),
    '## In French',
    '',
    `Every page above also exists in French under ${origin}/fr/ (for example ${origin}/fr/remote-jobs-senegal). The French list of pages is at ${origin}/fr/llms.txt. Job posts keep the language the employer wrote them in.`,
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } });
}
