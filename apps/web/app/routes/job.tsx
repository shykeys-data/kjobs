import { useState } from 'react';
import { Link, data, redirect, useFetcher } from 'react-router';
import type { Route } from './+types/job';
import { createReport, getJob, similarJobs } from '@kjobs/core';
import { CATEGORIES, EMPLOYMENT_LABEL, countryByIso, idFromJobSlug, reportCreateSchema, timeAgo } from '@kjobs/shared';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { Badge, VerifiedTag } from '../components/Badge';
import { JsonLd } from '../components/JsonLd';
import { Mark } from '../components/Mark';
import { SaveWide } from '../components/SaveButton';
import { jobPostingLd } from '../lib/jobld.server';
import { option } from '../lib/queries.server';
import { clip, listAnd, seoMeta } from '../lib/seo';
import { initialOf, logoColour, placeOf, sourceLabel, toCard } from '../lib/view.server';

const GONE_AFTER_DAYS = 90;
const day = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' }).format(new Date(iso));

export async function loader({ params, context }: Route.LoaderArgs) {
  const id = idFromJobSlug(params.slug);
  if (!id) throw data(null, { status: 404 });
  const job = await getJob(context.db, id, context.country);
  if (!job || job.status === 'pending' || job.status === 'rejected') throw data(null, { status: 404 });
  if (job.path !== `/job/${params.slug}`) throw redirect(job.path, 301);
  const closed = job.status === 'closed';
  if (closed && job.closedAt && Date.now() - Date.parse(job.closedAt) > GONE_AFTER_DAYS * 86_400_000) throw data(null, { status: 410 });

  const origin = context.config.PUBLIC_URL;
  const url = origin + job.path;
  const now = new Date();
  const visitor = option(context.country);
  const similar = (await similarJobs(context.db, job, context.country, closed ? 6 : 4)).map((j) => toCard(j, now));
  const cat = CATEGORIES.find((c) => c.slug === job.categorySlug);
  const names = job.countries.map((c) => countryByIso(c)?.name ?? c);
  const remote = job.workplace === 'REMOTE';
  const who =
    job.eligibility === 'COUNTRIES'
      ? names.length
        ? `${remote ? 'open to applicants in' : 'based in'} ${listAnd(names)}`
        : ''
      : job.eligibility === 'AFRICA'
        ? 'open to applicants anywhere in Africa'
        : job.eligibility === 'EMEA'
          ? 'open to applicants in Africa, Europe and the Middle East'
          : 'open to applicants worldwide';
  const type = (job.employmentType && EMPLOYMENT_LABEL[job.employmentType]) || 'Full-time';
  const src = sourceLabel(job);
  // AI-SEO: the first sentence answers the question on its own (brief, section 10).
  const lede = `${job.company.name} is hiring ${remote ? 'a remote' : 'a'} ${job.title}${who ? ` ${who}` : ''}; ${type.toLowerCase()}, posted ${day(job.postedAt)}, source: ${src}.`;
  const whereTag = remote ? (job.eligibility === 'COUNTRIES' && names.length === 1 ? `Remote, Open to ${names[0]}` : job.eligibility === 'WORLDWIDE' ? 'Remote, Worldwide' : 'Remote, Open to Africa') : placeOf(job);
  const crumbs = [
    { name: 'Home', to: '/' },
    { name: remote ? 'Remote jobs' : 'Jobs', to: remote ? '/remote-jobs-africa' : '/jobs?where=onsite' },
    ...(cat && remote ? [{ name: cat.name, to: `/remote-jobs-africa/${cat.slug}` }] : []),
    { name: job.title },
  ];
  const posting = closed ? null : jobPostingLd(job, url);
  const isBoard = job.source.tier === 'C';
  const boardName = job.source.credit ?? job.source.name;

  return {
    job: {
      id: job.id,
      path: job.path,
      title: job.title,
      company: job.company.name,
      companyPath: `/company/${job.company.slug}`,
      verified: job.company.verified,
      initial: initialOf(job.company.name),
      logoBg: logoColour(job.company.name),
      logoUrl: job.company.logoUrl,
      badge: job.badge,
      eligibility: job.eligibility,
      countries: names,
      openToVisitor: job.badge.tone !== 'closed',
      salary: job.salaryText,
      type,
      place: placeOf(job),
      posted: timeAgo(job.postedAt, now),
      postedIso: job.postedAt,
      postedDay: day(job.postedAt),
      imported: timeAgo(job.importedAt, now),
      checked: job.checkedAt ? timeAgo(job.checkedAt, now) : null,
      source: src,
      isEmployerPost: job.source.slug === 'korrect-jobs',
      isBoard,
      boardName,
      sourceUrl: job.sourceUrl,
      applyHref: closed ? null : `/api/jobs/${params.slug}/apply`,
      applyIsEmail: !job.applyUrl && Boolean(job.applyEmail),
      descriptionHtml: isBoard ? null : job.descriptionHtml,
      excerpt: job.excerpt,
      closed,
    },
    lede,
    visitor,
    similar,
    crumbs,
    ld: { '@context': 'https://schema.org', '@graph': [...(posting ? [posting] : []), breadcrumbLd(origin, crumbs, url)] },
    shareUrl: url,
    seo: {
      title: `${job.title} (${whereTag}) at ${job.company.name} | Korrect Jobs`,
      description: clip(lede),
      canonical: url,
      noindex: closed,
    },
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const id = idFromJobSlug(params.slug);
  if (!id) return data({ ok: false, message: 'This job no longer exists.' }, { status: 404 });
  const parsed = reportCreateSchema.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) return data({ ok: false, message: 'Pick what is wrong with this job.' }, { status: 400 });
  const r = await createReport(context.db, id, parsed.data, context.ip, context.config.APP_SECRET);
  if (r === 'rate_limited') return data({ ok: false, message: 'You have sent several reports in the last hour. Try again later.' }, { status: 429 });
  if (r === 'not_found') return data({ ok: false, message: 'This job no longer exists.' }, { status: 404 });
  return { ok: true, message: 'Thanks. A moderator will review this job.' };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

/** The whole description is in the HTML for search engines; long ones are folded until asked for. */
function Description({ html }: { html: string }) {
  const [open, setOpen] = useState(false);
  const long = html.length > 2400;
  return (
    <>
      <div className={long && !open ? 'prose desc-clip' : 'prose'} id="job-desc" dangerouslySetInnerHTML={{ __html: html }} />
      {long && (
        <button type="button" className="link-btn" aria-expanded={open} aria-controls="job-desc" onClick={() => setOpen(!open)} style={{ alignSelf: 'flex-start', minHeight: 44 }}>
          {open ? 'Show less' : 'Show the full description'}
        </button>
      )}
      <noscript>
        <style>{'.desc-clip{max-height:none}.desc-clip::after{display:none}'}</style>
      </noscript>
    </>
  );
}

function ReportBox() {
  const f = useFetcher<{ ok: boolean; message: string }>();
  if (f.data?.ok)
    return (
      <div role="status" className="status" style={{ fontWeight: 600, color: '#14532D' }}>
        {f.data.message}
      </div>
    );
  return (
    <details>
      <summary className="btn press" style={{ display: 'inline-flex', listStyle: 'none' }}>
        Report this job
      </summary>
      <f.Form method="post" style={{ marginTop: 12 }}>
        <label className="field">
          What is wrong?
          <select name="reason" defaultValue="fee_requested">
            <option value="fee_requested">They asked me to pay</option>
            <option value="scam">Fake company or job</option>
            <option value="closed">Job has closed</option>
            <option value="wrong_country">Wrong "who can apply" tag</option>
            <option value="duplicate">Posted twice</option>
            <option value="other">Something else</option>
          </select>
        </label>
        <label className="field">
          Details (optional)
          <textarea name="detail" rows={3} maxLength={1000} />
        </label>
        {f.data && !f.data.ok && (
          <p role="alert" className="notice-err" style={{ margin: 0 }}>
            {f.data.message}
          </p>
        )}
        <button type="submit" className="btn btn-dark press" style={{ alignSelf: 'flex-start' }} disabled={f.state !== 'idle'}>
          {f.state !== 'idle' ? 'Sending…' : 'Send report'}
        </button>
      </f.Form>
    </details>
  );
}

export default function Job({ loaderData: d }: Route.ComponentProps) {
  const j = d.job;
  const whoClass = j.eligibility === 'COUNTRIES' ? (j.openToVisitor ? 'who-open' : 'who-closed') : 'who-neutral';
  const applyLabel = j.applyIsEmail ? 'Apply by email' : j.isEmployerPost ? `Apply on ${j.company}'s site` : `Apply on ${j.source}`;
  const enc = encodeURIComponent;
  const text = `${j.title} at ${j.company}`;
  return (
    <div className="wrap job-page">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      {j.closed && (
        <div role="status" className="closed-note">
          This job has closed. Similar open jobs are listed below.
        </div>
      )}
      <div className="job-cols">
        <main id="main" className="job-main">
          <section className="box">
            <div className="job-title">
              <Mark job={j} size={60} />
              <div style={{ minWidth: 0 }}>
                <h1>{j.title}</h1>
                <div className="co">
                  <Link to={j.companyPath}>{j.company}</Link> {j.verified && <VerifiedTag />}
                </div>
              </div>
            </div>
            <p className="lede">{d.lede}</p>
            <div className={`who-box ${whoClass}`}>
              <Badge badge={j.badge} />
              <span>
                {j.eligibility === 'COUNTRIES' && j.countries.length > 0 && `${j.company} hires in ${listAnd(j.countries)}. `}
                {j.eligibility === 'AFRICA' && 'Anyone living in an African country can apply. '}
                {j.eligibility === 'EMEA' && 'Open to people in Africa, Europe and the Middle East. '}
                {j.eligibility === 'WORLDWIDE' && 'Open to people living anywhere. '}
                {!j.openToVisitor && (
                  <Link to={`/remote-jobs-${d.visitor.slug}`} style={{ color: 'inherit', textDecoration: 'underline' }}>
                    See jobs open to {d.visitor.name}
                  </Link>
                )}
              </span>
            </div>
            <dl className="facts">
              <div>
                <dt>Salary</dt>
                <dd className="num">{j.salary}</dd>
              </div>
              <div>
                <dt>Type</dt>
                <dd>{j.type}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{j.place}</dd>
              </div>
              <div>
                <dt>Posted</dt>
                <dd>
                  <time dateTime={j.postedIso}>{j.postedDay}</time>
                </dd>
              </div>
            </dl>
          </section>

          <section className="box">
            {j.descriptionHtml ? (
              <>
                <h2>About the job</h2>
                <Description html={j.descriptionHtml} />
              </>
            ) : (
              <>
                <h2>Summary</h2>
                <p className="lede" style={{ fontSize: 16 }}>
                  {j.excerpt}
                </p>
                <h2>Full description</h2>
                <p style={{ margin: 0, color: '#334155' }}>
                  The full description is on {j.boardName}, the site where this job was listed.
                </p>
                {j.sourceUrl && (
                  <a href={j.sourceUrl} rel="noopener" style={{ alignSelf: 'flex-start', fontWeight: 600 }}>
                    Read the full description on {j.boardName}
                  </a>
                )}
              </>
            )}
          </section>

          <section className="warn">
            <div className="t">
              <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#92400E" strokeWidth="2">
                <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />
                <path d="M12 8v5M12 16h.01" />
              </svg>
              Legitimate employers never ask you to pay.
            </div>
            <p>No fees for training, equipment, visas or "processing". If anyone asks, stop and tell us.</p>
            <ReportBox />
          </section>

          {d.similar.length > 0 && (
            <section className="similar">
              <h2 className="display" style={{ margin: 0, fontSize: 22 }}>
                Similar jobs
              </h2>
              {d.similar.map((s) => (
                <Link key={s.id} to={s.path} prefetch="intent">
                  <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    <span style={{ fontWeight: 600 }}>{s.title}</span>
                    <span style={{ color: '#475569' }}> · {s.company}</span>
                  </span>
                  <Badge badge={s.badge} />
                </Link>
              ))}
            </section>
          )}
        </main>

        <aside className="job-side">
          <div className="box">
            <div style={{ fontSize: 14, color: '#475569', lineHeight: 1.5 }}>
              Source: <strong style={{ color: '#042B52' }}>{j.source}</strong>
              {j.isBoard && j.sourceUrl && (
                <>
                  {' '}
                  (<a href={j.sourceUrl}>see the listing on {j.boardName}</a>)
                </>
              )}
              . You apply on their site. Korrect Jobs never collects applications or fees for this job.
            </div>
            {j.applyHref ? (
              <a href={j.applyHref} rel="nofollow" className="apply-btn press cta">
                {applyLabel}
              </a>
            ) : (
              <Link to="/remote-jobs-africa" className="btn">
                See open jobs
              </Link>
            )}
            <SaveWide job={{ id: j.id, path: j.path, title: j.title, company: j.company }} />
            <div className="small">
              Imported {j.imported}
              {j.checked && ` · last checked ${j.checked}`}
            </div>
          </div>
          <div className="box">
            <div style={{ fontWeight: 700 }}>Share this job</div>
            <div className="share">
              <a href={`https://wa.me/?text=${enc(`${text} ${d.shareUrl}`)}`} rel="noopener" target="_blank">
                WhatsApp
              </a>
              <a href={`https://t.me/share/url?url=${enc(d.shareUrl)}&text=${enc(text)}`} rel="noopener" target="_blank">
                Telegram
              </a>
              <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${enc(d.shareUrl)}`} rel="noopener" target="_blank">
                LinkedIn
              </a>
              <a href={`https://x.com/intent/post?url=${enc(d.shareUrl)}&text=${enc(text)}`} rel="noopener" target="_blank">
                X
              </a>
              <a href={`mailto:?subject=${enc(text)}&body=${enc(d.shareUrl)}`}>Email</a>
            </div>
          </div>
        </aside>
      </div>
      {j.applyHref && (
        <div className="apply-bar">
          <a href={j.applyHref} rel="nofollow" className="apply-btn press cta">
            {applyLabel}
          </a>
        </div>
      )}
    </div>
  );
}
