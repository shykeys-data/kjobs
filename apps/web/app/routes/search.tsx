import { Fragment, useEffect, useRef, useState } from 'react';
import { useFetcher, useNavigation, useSubmit } from 'react-router';
import type { Route } from './+types/search';
import { relatedForSearch, searchJobs } from '@kjobs/core';
import { CATEGORIES, EMPLOYMENT_LABELS, badgeLabel, categoryName, formatNumber, searchQuerySchema, stripLocale, withLocale, type Locale } from '@kjobs/shared';
import { Form, Link, alternates, requestLocale, useLocale } from '../lib/i18n';
import type { CountryOption } from '../lib/types';
import { JobRow } from '../components/JobCard';
import { AlertForm } from '../components/AlertForm';
import { option } from '../lib/queries.server';
import { toCard } from '../lib/view.server';
import { seoMeta } from '../lib/seo';
import type { CardVM } from '../lib/types';
import { closeAlertNudge, recordSearch, shouldNudgeAlert } from '../lib/history';
import { Recommended } from '../components/Recommended';
import { AdSlot } from '../components/AdSlot';
import { UI } from '../lib/ui';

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

const COPY = {
  en: {
    titleQ: (q: string, c: CountryOption) => `${q} jobs open to ${c.name} | Korrect Jobs`,
    title: (c: CountryOption) => `Search remote jobs open to ${c.name} | Korrect Jobs`,
    desc: (n: string, c: CountryOption) => `Search ${n} jobs open to applicants in ${c.name}. Filter by who can apply, job type and salary.`,
    kindOnsite: (c: CountryOption) => `jobs in ${c.name}`,
    kindWorld: 'remote jobs open worldwide',
    kindOpen: (c: CountryOption) => `remote jobs open to ${c.name}`,
    count: (n: string, q: string, kind: string) => `${n} ${q ? `“${q}” ` : ''}${kind}`,
    what: 'What',
    placeholder: 'Job title, skill or company…',
    where: 'Where',
    open: (c: CountryOption) => `Remote, open to ${c.name}`,
    africa: 'Remote, Africa-wide',
    worldwide: 'Remote, worldwide',
    onsite: (c: CountryOption) => `On-site in ${c.name}`,
    search: 'Search',
    closeFilters: 'Close filters',
    filters: 'Filters',
    reset: 'Reset',
    who: 'Who can apply',
    type: 'Job type',
    category: 'Category',
    allCategories: 'All categories',
    salary: 'Shows salary',
    verified: 'Verified employers only',
    applyFilters: 'Apply filters',
    showJobs: 'Show jobs',
    sortBy: 'Sort by',
    newest: 'Newest',
    best: 'Best match',
    related: (q: string) => `Related roles that don't use the words “${q}”`,
    nudge: 'Searching again? Let the jobs come to you.',
    hide: 'Hide this suggestion',
    alertLine: (q: string, c: CountryOption) => `Get new ${q ? `“${q}” ` : ''}jobs open to ${c.name} by email.`,
    noneH: 'No jobs match these filters',
    noneP: 'Tick more options under "Who can apply", or create an alert above and we\'ll send matches as they arrive.',
    resetFilters: 'Reset filters',
    loading: 'Loading…',
    more: 'Show 20 more jobs',
    next: 'Next 20 jobs',
  },
  fr: {
    titleQ: (q: string, c: CountryOption) => `Offres « ${q} » ouvertes ${c.in} | Korrect Jobs`,
    title: (c: CountryOption) => `Chercher des emplois à distance ouverts ${c.in} | Korrect Jobs`,
    desc: (n: string, c: CountryOption) => `Cherchez parmi ${n} offres ouvertes aux candidats ${c.in}. Filtrez par qui peut postuler, type de contrat et salaire.`,
    kindOnsite: (c: CountryOption) => `offres ${c.in}`,
    kindWorld: 'emplois à distance ouverts au monde entier',
    kindOpen: (c: CountryOption) => `emplois à distance ouverts ${c.in}`,
    count: (n: string, q: string, kind: string) => `${n} ${kind}${q ? ` pour « ${q} »` : ''}`,
    what: 'Quoi',
    placeholder: 'Poste, compétence ou entreprise…',
    where: 'Où',
    open: (c: CountryOption) => `À distance, ouvert ${c.in}`,
    africa: 'À distance, toute l’Afrique',
    worldwide: 'À distance, monde entier',
    onsite: (c: CountryOption) => `Sur site ${c.in}`,
    search: 'Chercher',
    closeFilters: 'Fermer les filtres',
    filters: 'Filtres',
    reset: 'Réinitialiser',
    who: 'Qui peut postuler',
    type: 'Type de contrat',
    category: 'Domaine',
    allCategories: 'Tous les domaines',
    salary: 'Salaire indiqué',
    verified: 'Employeurs vérifiés seulement',
    applyFilters: 'Appliquer les filtres',
    showJobs: 'Voir les offres',
    sortBy: 'Trier par',
    newest: 'Plus récentes',
    best: 'Plus pertinentes',
    related: (q: string) => `Postes proches qui n’emploient pas les mots « ${q} »`,
    nudge: 'Vous cherchez encore ? Laissez les offres venir à vous.',
    hide: 'Masquer cette suggestion',
    alertLine: (q: string, c: CountryOption) => `Recevez par e-mail les nouvelles offres${q ? ` « ${q} »` : ''} ouvertes ${c.in}.`,
    noneH: 'Aucune offre ne correspond à ces filtres',
    noneP: 'Cochez plus d’options sous « Qui peut postuler », ou créez une alerte plus haut et nous vous enverrons les offres dès leur arrivée.',
    resetFilters: 'Réinitialiser les filtres',
    loading: 'Chargement…',
    more: 'Voir 20 offres de plus',
    next: '20 offres suivantes',
  },
} satisfies Record<Locale, unknown>;

export async function loader({ request, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const t = COPY[locale];
  const url = new URL(request.url);
  const { where, query } = readParams(url, context.country);
  const result = await searchJobs(context.db, query, context.country);
  const now = new Date();
  // First page of a keyword search: also show jobs that mean the same but use other words.
  const related =
    query.q && !query.cursor && result.items.length
      ? (await relatedForSearch(context.db, query, context.country, result.items.map((j) => j.id)).catch(() => [])).map((j) => toCard(j, now, locale, context.country))
      : [];
  const country = option(context.country, locale);
  const origin = context.config.PUBLIC_URL;
  const urls = alternates(origin, '/jobs');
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
    items: result.items.map((j) => toCard(j, now, locale, context.country)),
    related,
    nextCursor: result.nextCursor,
    total: result.total,
    counts: result.counts,
    categories: CATEGORIES.map((c) => ({ slug: c.slug, name: categoryName(c.slug, locale) })),
    seo: {
      title: query.q ? t.titleQ(query.q, country) : t.title(country),
      description: t.desc(formatNumber(result.total, locale), country),
      canonical: urls[locale],
      locale,
      noindex: true,
    },
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

const WHO = [
  { key: 'open', bg: '#DCFCE7', fg: '#166534' },
  { key: 'africa', bg: '#CCFBF1', fg: '#115E59' },
  { key: 'emea', bg: '#EDE9FE', fg: '#5B21B6' },
  { key: 'worldwide', bg: '#EEF2F7', fg: '#334155' },
] as const;
const TYPES = ['full_time', 'part_time', 'contract', 'internship'] as const;

export default function Search({ loaderData: d }: Route.ComponentProps) {
  const locale = useLocale();
  const t = COPY[locale];
  const n = (v: number) => formatNumber(v, locale);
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
  const co = d.country;
  const kind = d.where === 'onsite' ? t.kindOnsite(co) : d.who.length === 1 && d.who[0] === 'worldwide' ? t.kindWorld : t.kindOpen(co);
  const countLine = t.count(n(d.total), d.q, kind);
  const items = [...d.items, ...extra];
  const busy = nav.state === 'loading' && stripLocale(nav.location?.pathname ?? '') === '/jobs';
  const moreUrl = () => {
    const u = new URL(window.location.href);
    u.searchParams.set('cursor', cursor!);
    return withLocale(`/jobs?${u.searchParams.toString()}`, locale);
  };

  return (
    <>
      <div className="search-bar">
        <Form method="get" action="/jobs" role="search" className="wrap">
          <label className="field q">
            {t.what}
            <input type="search" name="q" defaultValue={d.q} enterKeyHint="search" maxLength={100} placeholder={t.placeholder} />
          </label>
          <label className="field w">
            {t.where}
            <select name="where" defaultValue={d.where}>
              <option value="open">{t.open(co)}</option>
              <option value="africa">{t.africa}</option>
              <option value="worldwide">{t.worldwide}</option>
              <option value="onsite">{t.onsite(co)}</option>
            </select>
          </label>
          <button type="submit" className="btn btn-primary press cta">
            {t.search}
          </button>
        </Form>
      </div>

      <div className="wrap results-layout">
        {open && <button type="button" className="sheet-backdrop" aria-label={t.closeFilters} onClick={() => setOpen(false)} />}
        <Form ref={filters} method="get" action="/jobs" className="filters" aria-label={t.filters} data-open={open} onChange={onFilter} onSubmit={() => setOpen(false)} id="filters">
          <input type="hidden" name="q" value={d.q} />
          <input type="hidden" name="where" value={d.where} />
          <div className="filters-head">
            <span style={{ fontWeight: 700 }}>{t.filters}</span>
            <Link to={`/jobs?where=${d.where}${d.q ? `&q=${encodeURIComponent(d.q)}` : ''}`} className="link-btn" replace>
              {t.reset}
            </Link>
          </div>
          {d.where !== 'onsite' && (
            <fieldset>
              <legend>{t.who}</legend>
              {WHO.map((o) => (
                <label key={o.key} className="check">
                  <input type="checkbox" name="who" value={o.key} defaultChecked={d.who.includes(o.key)} />
                  <span className="badge" style={{ background: o.bg, color: o.fg }}>
                    {badgeLabel(o.key, d.country.iso2, locale)}
                  </span>
                  <span className="count num">{n(d.counts[o.key])}</span>
                </label>
              ))}
            </fieldset>
          )}
          <fieldset>
            <legend>{t.type}</legend>
            {TYPES.map((v) => (
              <label key={v} className="check">
                <input type="checkbox" name="type" value={v} defaultChecked={d.type.includes(v)} />
                {EMPLOYMENT_LABELS[locale][v]}
              </label>
            ))}
          </fieldset>
          <label className="field">
            {t.category}
            <select name="category" defaultValue={d.category}>
              <option value="">{t.allCategories}</option>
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
              {t.salary}
            </label>
            <label className="check">
              <input type="checkbox" name="verified" value="1" defaultChecked={d.verified} />
              {t.verified}
            </label>
          </div>
          <input type="hidden" name="sort" value={d.sort} />
          <noscript>
            <button type="submit" className="btn btn-primary">
              {t.applyFilters}
            </button>
          </noscript>
          <button type="submit" className="btn btn-primary press apply">
            {t.showJobs}
          </button>
        </Form>

        <main id="main" className="results" aria-busy={busy}>
          <div className="results-head">
            <h1 aria-live="polite">{countLine}</h1>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" className="btn press filters-toggle" aria-controls="filters" aria-expanded={open} onClick={() => setOpen(true)}>
                {t.filters}
              </button>
              <label className="field">
                {t.sortBy}
                <select
                  name="sort"
                  form="filters"
                  defaultValue={d.sort}
                  onChange={(e) => {
                    const f = e.currentTarget.form;
                    if (f) submit(f, { replace: true });
                  }}
                >
                  <option value="newest">{t.newest}</option>
                  <option value="relevance" disabled={!d.q}>
                    {t.best}
                  </option>
                </select>
              </label>
            </div>
          </div>

          <div className={`alert-strip${nudge ? ' nudge' : ''}`} onSubmitCapture={() => closeAlertNudge('created')}>
            {nudge && (
              <div className="nudge-head">
                <strong>{t.nudge}</strong>
                <button
                  type="button"
                  className="nudge-x"
                  aria-label={t.hide}
                  onClick={() => {
                    closeAlertNudge('dismissed');
                    setNudge(false);
                  }}
                >
                  ×
                </button>
              </div>
            )}
            <span>{t.alertLine(d.q, co)}</span>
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
              <strong>{t.noneH}</strong>
              <span style={{ color: '#475569' }}>{t.noneP}</span>
              <Link to="/jobs" className="btn press">
                {t.resetFilters}
              </Link>
            </div>
          )}

          {cursor && (
            <button type="button" className="btn press" style={{ alignSelf: 'center' }} disabled={more.state !== 'idle'} onClick={() => more.load(moreUrl())}>
              {more.state !== 'idle' ? t.loading : t.more}
            </button>
          )}
          {d.related.length > 0 && (
            <section className="related" aria-labelledby="related-h">
              <h2 id="related-h" className="display" style={{ margin: '8px 0 0', fontSize: 20 }}>
                {t.related(d.q)}
              </h2>
              {d.related.map((j) => (
                <JobRow key={j.id} job={j} />
              ))}
            </section>
          )}
          <Recommended title={UI[locale].recsAlsoLike} />

          {cursor && (
            <noscript>
              <a className="btn" href={`?cursor=${encodeURIComponent(cursor)}`}>
                {t.next}
              </a>
            </noscript>
          )}
        </main>
      </div>
    </>
  );
}
