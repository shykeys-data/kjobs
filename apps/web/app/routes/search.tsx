import { Fragment, useEffect, useRef, useState } from 'react';
import { Form, Link, useFetcher, useNavigation, useSubmit } from 'react-router';
import type { Route } from './+types/search';
import { searchJobs } from '@kjobs/core';
import { CATEGORIES, searchQuerySchema } from '@kjobs/shared';
import { JobRow } from '../components/JobCard';
import { AlertForm } from '../components/AlertForm';
import { option } from '../lib/queries.server';
import { toCard } from '../lib/view.server';
import { seoMeta } from '../lib/seo';
import type { CardVM } from '../lib/types';
import { closeAlertNudge, recordSearch, shouldNudgeAlert } from '../lib/history';
import { Recommended } from '../components/Recommended';
import { AdSlot } from '../components/AdSlot';

const WHERE = ['open', 'africa', 'worldwide', 'onsite'] as const;
type Where = (typeof WHERE)[number];

function readParams(url: URL, visitor: string) {
  const p = url.searchParams;
  const where = (WHERE as readonly string[]).includes(p.get('where') ?? '') ? (p.get('where') as Where) : 'open';
  const who = p.getAll('who').flatMap((v) => v.split(',')).filter((v) => ['open', 'africa', 'emea', 'worldwide'].includes(v));
  if (!who.length && where === 'africa') who.push('africa');
  if (!who.length && where === 'worldwide') who.push('worldwide');
  const types = p.getAll('type').flatMap((v) => v.split(',')).filter(Boolean);
  const raw = {
    q: p.get('q') ?? '',
    country: visitor,
    workplace: where === 'onsite' ? 'onsite' : 'remote',
    who: who.join(',') || undefined,
    category: p.get('category') || undefined,
    type: types.join(',') || undefined,
    salary: p.get('salary') ? '1' : undefined,
    verified: p.get('verified') ? '1' : undefined,
    sort: p.get('sort') === 'relevance' ? 'relevance' : 'newest',
    cursor: p.get('cursor') || undefined,
    limit: '20',
  };
  const parsed = searchQuerySchema.safeParse(raw);
  return { where, query: parsed.success ? parsed.data : searchQuerySchema.parse({ country: visitor }) };
}

export async function loader({ request, context }: Route.LoaderArgs) {
  const url = new URL(request.url);
  const { where, query } = readParams(url, context.country);
  const result = await searchJobs(context.db, query, context.country);
  const now = new Date();
  const country = option(context.country);
  const origin = context.config.PUBLIC_URL;
  return {
    country,
    where,
    q: query.q,
    who: query.who as string[],
    type: query.type as string[],
    category: query.category ?? '',
    salary: query.salary,
    verified: query.verified,
    sort: query.sort,
    items: result.items.map((j) => toCard(j, now)),
    nextCursor: result.nextCursor,
    total: result.total,
    counts: result.counts,
    categories: CATEGORIES.map((c) => ({ slug: c.slug, name: c.name })),
    seo: {
      title: query.q ? `${query.q} jobs open to ${country.name} | Korrect Jobs` : `Search remote jobs open to ${country.name} | Korrect Jobs`,
      description: `Search ${result.total.toLocaleString('en-US')} jobs open to applicants in ${country.name}. Filter by who can apply, job type and salary.`,
      canonical: `${origin}/jobs`,
      noindex: true,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

const WHO = [
  { key: 'open', label: (c: string) => `Open to ${c}`, bg: '#DCFCE7', fg: '#166534' },
  { key: 'africa', label: () => 'Africa-wide', bg: '#CCFBF1', fg: '#115E59' },
  { key: 'emea', label: () => 'Africa/EMEA', bg: '#EDE9FE', fg: '#5B21B6' },
  { key: 'worldwide', label: () => 'Worldwide', bg: '#EEF2F7', fg: '#334155' },
] as const;
const TYPES = [
  ['full_time', 'Full-time'],
  ['part_time', 'Part-time'],
  ['contract', 'Contract'],
  ['internship', 'Internship'],
] as const;

export default function Search({ loaderData: d }: Route.ComponentProps) {
  const submit = useSubmit();
  const nav = useNavigation();
  const filters = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [extra, setExtra] = useState<CardVM[]>([]);
  const [cursor, setCursor] = useState<string | null>(d.nextCursor);
  const more = useFetcher<typeof loader>();
  const [nudge, setNudge] = useState(false);

  // Remember the search on this device; after the second one, suggest an alert instead of searching again.
  useEffect(() => {
    const h = recordSearch(d.q, d.category);
    setNudge(shouldNudgeAlert(h));
  }, [d.q, d.category]);

  // A new search replaces the list.
  useEffect(() => {
    setExtra([]);
    setCursor(d.nextCursor);
  }, [d]);
  useEffect(() => {
    if (more.state === 'idle' && more.data) {
      setExtra((e) => [...e, ...more.data!.items]);
      setCursor(more.data.nextCursor);
    }
  }, [more.state, more.data]);

  const onFilter = () => {
    if (window.matchMedia('(max-width: 860px)').matches) return; // the sheet applies on "Show jobs"
    if (filters.current) submit(filters.current, { replace: true, preventScrollReset: true });
  };
  const c = d.country.name;
  const kind = d.where === 'onsite' ? `jobs in ${c}` : d.who.length === 1 && d.who[0] === 'worldwide' ? 'remote jobs open worldwide' : `remote jobs open to ${c}`;
  const countLine = `${d.total.toLocaleString('en-US')} ${d.q ? `“${d.q}” ` : ''}${kind}`;
  const items = [...d.items, ...extra];
  const busy = nav.state === 'loading' && nav.location?.pathname === '/jobs';
  const moreUrl = () => {
    const u = new URL(window.location.href);
    u.searchParams.set('cursor', cursor!);
    return `/jobs?${u.searchParams.toString()}`;
  };

  return (
    <>
      <div className="search-bar">
        <Form method="get" action="/jobs" role="search" className="wrap">
          <label className="field q">
            What
            <input type="search" name="q" defaultValue={d.q} enterKeyHint="search" maxLength={100} placeholder="Job title, skill or company…" />
          </label>
          <label className="field w">
            Where
            <select name="where" defaultValue={d.where}>
              <option value="open">Remote, open to {c}</option>
              <option value="africa">Remote, Africa-wide</option>
              <option value="worldwide">Remote, worldwide</option>
              <option value="onsite">On-site in {c}</option>
            </select>
          </label>
          <button type="submit" className="btn btn-primary press cta">
            Search
          </button>
        </Form>
      </div>

      <div className="wrap results-layout">
        {open && <button type="button" className="sheet-backdrop" aria-label="Close filters" onClick={() => setOpen(false)} />}
        <Form ref={filters} method="get" action="/jobs" className="filters" aria-label="Filters" data-open={open} onChange={onFilter} onSubmit={() => setOpen(false)} id="filters">
          <input type="hidden" name="q" value={d.q} />
          <input type="hidden" name="where" value={d.where} />
          <div className="filters-head">
            <span style={{ fontWeight: 700 }}>Filters</span>
            <Link to={`/jobs?where=${d.where}${d.q ? `&q=${encodeURIComponent(d.q)}` : ''}`} className="link-btn" replace>
              Reset
            </Link>
          </div>
          {d.where !== 'onsite' && (
            <fieldset>
              <legend>Who can apply</legend>
              {WHO.map((o) => (
                <label key={o.key} className="check">
                  <input type="checkbox" name="who" value={o.key} defaultChecked={d.who.includes(o.key)} />
                  <span className="badge" style={{ background: o.bg, color: o.fg }}>
                    {o.label(c)}
                  </span>
                  <span className="count num">{d.counts[o.key].toLocaleString('en-US')}</span>
                </label>
              ))}
            </fieldset>
          )}
          <fieldset>
            <legend>Job type</legend>
            {TYPES.map(([v, label]) => (
              <label key={v} className="check">
                <input type="checkbox" name="type" value={v} defaultChecked={d.type.includes(v)} />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="field">
            Category
            <select name="category" defaultValue={d.category}>
              <option value="">All categories</option>
              {d.categories.map((cat) => (
                <option key={cat.slug} value={cat.slug}>
                  {cat.name}
                </option>
              ))}
            </select>
          </label>
          <div>
            <label className="check">
              <input type="checkbox" name="salary" value="1" defaultChecked={d.salary} />
              Shows salary
            </label>
            <label className="check">
              <input type="checkbox" name="verified" value="1" defaultChecked={d.verified} />
              Verified employers only
            </label>
          </div>
          <input type="hidden" name="sort" value={d.sort} />
          <noscript>
            <button type="submit" className="btn btn-primary">
              Apply filters
            </button>
          </noscript>
          <button type="submit" className="btn btn-primary press apply">
            Show jobs
          </button>
        </Form>

        <main id="main" className="results" aria-busy={busy}>
          <div className="results-head">
            <h1 aria-live="polite">{countLine}</h1>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" className="btn press filters-toggle" aria-controls="filters" aria-expanded={open} onClick={() => setOpen(true)}>
                Filters
              </button>
              <label className="field">
                Sort by
                <select
                  name="sort"
                  form="filters"
                  defaultValue={d.sort}
                  onChange={(e) => {
                    const f = e.currentTarget.form;
                    if (f) submit(f, { replace: true });
                  }}
                >
                  <option value="newest">Newest</option>
                  <option value="relevance" disabled={!d.q}>
                    Best match
                  </option>
                </select>
              </label>
            </div>
          </div>

          <div className={`alert-strip${nudge ? ' nudge' : ''}`} onSubmitCapture={() => closeAlertNudge('created')}>
            {nudge && (
              <div className="nudge-head">
                <strong>Searching again? Let the jobs come to you.</strong>
                <button
                  type="button"
                  className="nudge-x"
                  aria-label="Hide this suggestion"
                  onClick={() => {
                    closeAlertNudge('dismissed');
                    setNudge(false);
                  }}
                >
                  ×
                </button>
              </div>
            )}
            <span>Get new {d.q ? `“${d.q}” ` : ''}jobs open to {c} by email.</span>
            <AlertForm scope={{ country: d.country.iso2, q: d.q || undefined, category: d.category || undefined, workplace: d.where === 'onsite' ? 'onsite' : 'remote' }} compact />
          </div>

          {items.map((j, i) => (
            <Fragment key={j.id}>
              <JobRow job={j} />
              {i === 4 && <AdSlot placement="list" />}
            </Fragment>
          ))}

          {!items.length && (
            <div className="empty">
              <strong>No jobs match these filters</strong>
              <span style={{ color: '#475569' }}>Tick more options under "Who can apply", or create an alert above and we'll send matches as they arrive.</span>
              <Link to="/jobs" className="btn press">
                Reset filters
              </Link>
            </div>
          )}

          {cursor && (
            <button type="button" className="btn press" style={{ alignSelf: 'center' }} disabled={more.state !== 'idle'} onClick={() => more.load(moreUrl())}>
              {more.state !== 'idle' ? 'Loading…' : 'Show 20 more jobs'}
            </button>
          )}
          <Recommended title="You might also like" />

          {cursor && (
            <noscript>
              <a className="btn" href={`?cursor=${encodeURIComponent(cursor)}`}>
                Next 20 jobs
              </a>
            </noscript>
          )}
        </main>
      </div>
    </>
  );
}
