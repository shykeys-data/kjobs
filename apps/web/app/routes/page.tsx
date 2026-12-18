import { Link, useMatches } from 'react-router';
import type { Route } from './+types/page';
import { Breadcrumbs } from '../components/Breadcrumbs';
import { seoMeta } from '../lib/seo';

const CONTACT = 'info@korrectjobs.com';
const UPDATED = '16 December 2026';

const PAGES: Record<string, { path: string; title: string; h1: string; description: string }> = {
  about: { path: '/about', title: 'About Korrect Jobs', h1: 'About Korrect Jobs', description: 'Korrect Jobs lists remote and local jobs for people in Africa and says on every job which countries can apply.' },
  sourcing: { path: '/how-we-source-jobs', title: 'How we source jobs', h1: 'How we source jobs', description: 'Where Korrect Jobs gets its jobs, how we decide who can apply, and how we check every job for scams before it goes live.' },
  scam: { path: '/report-a-scam', title: 'Report a scam', h1: 'Report a scam', description: 'Seen a job on Korrect Jobs that asks for money or looks fake? Here is how to report it and what happens next.' },
  privacy: { path: '/privacy', title: 'Privacy policy', h1: 'Privacy policy', description: 'What Korrect Jobs collects, why, how long we keep it, and how to get it deleted.' },
  terms: { path: '/terms', title: 'Terms of use', h1: 'Terms of use', description: 'The terms for using Korrect Jobs as a job seeker or an employer.' },
  contact: { path: '/contact', title: 'Contact Korrect Jobs', h1: 'Contact us', description: 'How to reach the Korrect Jobs team about a job, your alerts, posting a job or partnerships.' },
};

export async function loader({ context }: Route.LoaderArgs) {
  const origin = context.config.PUBLIC_URL;
  const sources = await context.db
    .selectFrom('sources')
    .select(['name', 'tier', 'type', 'home_url', 'terms_url', 'schedule_minutes'])
    .where('enabled', '=', 1)
    .orderBy('tier')
    .orderBy('name')
    .execute();
  return {
    origin,
    sources: sources.map((s) => ({ name: s.name, tier: s.tier, type: s.type, home: s.home_url, terms: s.terms_url, every: s.schedule_minutes })),
  };
}

export const meta: Route.MetaFunction = ({ data, matches }) => {
  const id = matches[matches.length - 1]?.id ?? '';
  const p = PAGES[id];
  if (!p || !data) return [];
  return seoMeta({ title: `${p.title} | Korrect Jobs`, description: p.description, canonical: data.origin + p.path });
};

function every(min: number): string {
  if (!min) return 'when employers post';
  if (min < 60) return `every ${min} minutes`;
  if (min % 1440 === 0) return min === 1440 ? 'once a day' : `every ${min / 1440} days`;
  return `every ${min / 60} hours`;
}

function Body({ id, sources }: { id: string; sources: Route.ComponentProps['loaderData']['sources'] }) {
  switch (id) {
    case 'about':
      return (
        <>
          <p>
            Korrect Jobs is a job board for people who live in Africa. Most remote job boards leave you to work out whether a job accepts applicants from your country. We read
            each job, tag who can apply, and put the jobs you can actually get first.
          </p>
          <h2>What we do</h2>
          <ul>
            <li>Collect remote and local jobs from employers' own careers pages and from job boards whose terms allow it.</li>
            <li>Tag every job: open to your country, Africa-wide, Africa/EMEA, or worldwide.</li>
            <li>Check every job for scam signs before it goes live, and hold doubtful ones for a person to review.</li>
            <li>Send you to the original posting to apply. We never take applications or fees from job seekers.</li>
          </ul>
          <h2>Who runs it</h2>
          <p>Korrect Jobs is part of the Korrect family of sites and is run from Lagos, Nigeria.</p>
          <p>
            <Link to="/how-we-source-jobs">Read how we source jobs</Link> or <Link to="/contact">get in touch</Link>.
          </p>
        </>
      );
    case 'sourcing':
      return (
        <>
          <p>
            Every job on Korrect Jobs shows where it came from, and the Apply button takes you to that original posting. This page lists our sources, how often we check them, and
            the checks every job goes through.
          </p>
          <h2>Our sources</h2>
          <table>
            <thead>
              <tr>
                <th scope="col">Source</th>
                <th scope="col">Kind</th>
                <th scope="col">Checked</th>
              </tr>
            </thead>
            <tbody>
              {sources.map((s) => (
                <tr key={s.name}>
                  <td>{s.home ? <a href={s.home}>{s.name}</a> : s.name}</td>
                  <td>{s.type === 'employer' ? 'Posted on Korrect Jobs by the employer' : s.type === 'ats' ? "Employers' own careers pages" : 'Job board (free public feed)'}</td>
                  <td>{every(s.every)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>We only use feeds whose terms allow reuse, and we follow each board's attribution rules. Jobs from boards credit the board by name and link back to it.</p>
          <h2>How we decide who can apply</h2>
          <p>
            We read the countries, regions and time zones each job lists. A job that names countries gets "Open to [country]" for those countries. A job open across Africa gets
            "Africa-wide", one open across Europe, the Middle East and Africa gets "Africa/EMEA", and one with no location limit gets "Worldwide". When the text is unclear, a person
            reviews the job before it goes live.
          </p>
          <h2>How we check for scams</h2>
          <p>
            Before a job goes live we score it for scam signs: requests for fees, pay far above the norm, company details that don't match, and apply links to suspicious places.
            High scores are blocked; borderline ones wait for a moderator. You can report any job from its page.
          </p>
          <h2>How fresh the jobs are</h2>
          <p>We re-check each source on the schedule above. When a job is no longer listed at its source, we close it on Korrect Jobs at that check.</p>
        </>
      );
    case 'scam':
      return (
        <>
          <p>
            <strong>Legitimate employers never ask you to pay.</strong> No fees for training, equipment, visas or "processing". If anyone asks you for money after you found a job
            on Korrect Jobs, stop replying and tell us.
          </p>
          <h2>How to report a job</h2>
          <ol>
            <li>Open the job on Korrect Jobs.</li>
            <li>Tap "Report this job" under "Legitimate employers never ask you to pay".</li>
            <li>Pick what is wrong and add any details, such as the message you received.</li>
          </ol>
          <p>A moderator reviews every report. If you can't find the job any more, email {CONTACT} with the job title, company and what happened.</p>
          <h2>If you already paid</h2>
          <p>
            Contact your bank or mobile money provider straight away, keep every message and receipt, and report it to the police. Our guide{' '}
            <Link to="/guides/spot-a-fake-remote-job">How to spot a fake remote job</Link> explains the warning signs.
          </p>
        </>
      );
    case 'privacy':
      return (
        <>
          <p className="updated">Last updated {UPDATED}</p>
          <h2>What we collect</h2>
          <ul>
            <li>
              <strong>Job alerts:</strong> your email address and the search you saved, so we can send matching jobs.
            </li>
            <li>
              <strong>Employers:</strong> your work email, company name and the job you post.
            </li>
            <li>
              <strong>Reports:</strong> what you tell us about a job, and a scrambled form of your IP address to stop abuse.
            </li>
            <li>
              <strong>Your country choice:</strong> a cookie that remembers the country you picked under "Jobs for".
            </li>
            <li>
              <strong>Saved jobs:</strong> kept in your own browser only. We never see them.
            </li>
            <li>
              <strong>Recommendations:</strong> your recent searches and the jobs you opened are stored on your device, not on our servers. To suggest jobs, your
              browser sends us up to two search terms and two job categories; we don't keep them. Use "Clear my history" on the home page to wipe them.
            </li>
          </ul>
          <h2>What we don't do</h2>
          <p>We don't sell your data, and we don't take job applications. When you apply, you do it on the employer's or board's own site under their privacy policy.</p>
          <h2>How long we keep it</h2>
          <p>We keep your alert until you unsubscribe. Every alert email has a one-click unsubscribe link.</p>
          <h2>Your rights</h2>
          <p>
            To see, correct or delete what we hold about you, email {CONTACT}. Nigeria's Data Protection Act 2023 and similar laws in other African countries give you these
            rights.
          </p>
        </>
      );
    case 'terms':
      return (
        <>
          <p className="updated">Last updated {UPDATED}</p>
          <h2>For job seekers</h2>
          <p>
            Korrect Jobs is free. We list jobs from employers and other job boards and send you to the original posting to apply. We check jobs for scam signs, but we can't
            guarantee every listing, and the employer is responsible for its job and hiring process. Never pay anyone to get a job.
          </p>
          <h2>For employers</h2>
          <p>
            Posting is free. Your job must be a real opening, say honestly who can apply, and must not ask applicants for money at any stage. We may edit tags, hold a job for
            review, or remove it if it breaks these rules.
          </p>
          <h2>Content from other sites</h2>
          <p>Jobs from other boards and careers pages stay the property of their owners. We show them under each source's terms and link back to them.</p>
          <h2>Contact</h2>
          <p>Questions about these terms: {CONTACT}.</p>
        </>
      );
    default:
      return (
        <>
          <p>
            Email <a href={`mailto:${CONTACT}`}>{CONTACT}</a>. We reply within two working days.
          </p>
          <h2>Quick answers</h2>
          <ul>
            <li>
              <strong>A job asked you to pay?</strong> <Link to="/report-a-scam">Report it</Link>.
            </li>
            <li>
              <strong>Too many alert emails?</strong> Use the unsubscribe link at the bottom of any alert.
            </li>
            <li>
              <strong>Hiring?</strong> <Link to="/post-a-job">Post a job for free</Link>.
            </li>
          </ul>
        </>
      );
  }
}

export default function Page({ loaderData: d }: Route.ComponentProps) {
  const matches = useMatches();
  const id = matches[matches.length - 1]?.id ?? 'contact';
  const p = PAGES[id] ?? PAGES.contact!;
  return (
    <main id="main" className="wrap page">
      <Breadcrumbs items={[{ name: 'Home', to: '/' }, { name: p.h1 }]} />
      <h1>{p.h1}</h1>
      <Body id={id} sources={d.sources} />
    </main>
  );
}
