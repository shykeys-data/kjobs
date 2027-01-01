import { data } from 'react-router';
import type { Route } from './+types/hub';
import { searchJobs } from '@kjobs/core';
import { CATEGORIES, CITIES, categoryName, cityName, countryBySlug, formatDay, formatNumber, formatTime, searchQuerySchema, type Locale } from '@kjobs/shared';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { JobRow } from '../components/JobCard';
import { AlertForm } from '../components/AlertForm';
import { JsonLd } from '../components/JsonLd';
import { CITY_MIN_JOBS, HUB_MIN_JOBS, africaStats, cityLocalCounts, countryHubStats, hubIndexable, listedHubs, option } from '../lib/queries.server';
import { toCard } from '../lib/view.server';
import { clip, seoMeta } from '../lib/seo';
import { guidesFor } from '../lib/guides';
import { Link, alternates, requestLocale, useLocale, useUi } from '../lib/i18n';
import { UI } from '../lib/ui';
import type { CountryOption } from '../lib/types';

const PREFIX = 'remote-jobs-';

/** The country a hub covers, or null for all of Africa. */
type Where = CountryOption | null;

const COPY = {
  en: {
    place: (c: Where) => c?.name ?? 'Africa',
    h1: (c: Where, cat: string | null) =>
      c ? `${cat ? `Remote ${cat.toLowerCase()} jobs` : 'Remote jobs'} open to applicants in ${c.name}` : cat ? `Remote ${cat.toLowerCase()} jobs open to Africans` : 'Remote jobs open to applicants in Africa',
    intro: (c: Where, date: string, total: string, cat: string | null) =>
      `On ${date}, Korrect Jobs lists ${total} ${cat ? `remote ${cat.toLowerCase()} jobs` : 'remote jobs'} open to applicants in ${c ? c.name : 'African countries'}.`,
    usd: (p: number) => `${p}% state pay in US dollars.`,
    top: (a: string, ap: number, b: string, bp: number) => `${a} (${ap}%) and ${b.toLowerCase()} (${bp}%) have the most openings.`,
    crumbAfrica: 'Remote jobs in Africa',
    who: (c: Where) => (c ? `people living in ${c.name}` : 'people living in Africa'),
    whoTo: (c: Where) => (c ? `people living in ${c.name}` : 'people living in Africa'),
    faqCount: (c: Where) => `How many remote jobs can ${COPY.en.who(c)} apply to?`,
    faqCountA: (c: Where, date: string, live: string, week: string) =>
      `On ${date}, Korrect Jobs lists ${live} remote jobs open to ${COPY.en.whoTo(c)}, and ${week} were added in the last 7 days. The count updates as jobs are imported several times a day.`,
    faqFields: (c: Where) => `Which remote jobs are most common for ${COPY.en.who(c)}?`,
    faqFieldsA: (list: string) => `The most common fields are ${list}. Pick a field above to see only those jobs.`,
    fieldCount: (name: string, n: string) => `${name.toLowerCase()} (${n} jobs)`,
    faqUsd: 'Do these remote jobs pay in US dollars?',
    faqUsdA: (c: Where, p: number) => `${p}% of the remote jobs open to ${COPY.en.whoTo(c)} state their pay in US dollars. Each job shows its salary when the employer gives one.`,
    faqFee: 'Do I have to pay to apply?',
    faqFeeA:
      'No. Korrect Jobs is free for job seekers, and you apply on the employer\'s or job board\'s own page. A real employer never asks you to pay for training, equipment, a visa or "processing". Report any job that does.',
    faqAlert: 'How do I get new jobs by email?',
    faqAlertA: (c: Where) =>
      `Create a job alert on this page. You choose instant, daily or weekly emails with new remote jobs open to ${c ? c.name : 'your country'}, and every email has a one-click unsubscribe link.`,
    statLive: (c: Where) => (c ? `remote jobs open to ${c.name}` : 'remote jobs open to Africans'),
    statWeek: 'new in the last 7 days',
    statUsd: 'state pay in US dollars',
    statAfrica: 'open to all of Africa',
    pct: (p: number) => `${p}%`,
    title: (h1: string, total: string) => `${h1} (${total} live) | Korrect Jobs`,
    desc: (intro: string) => `${intro} Each job says who can apply. Apply on the original posting, never for a fee.`,
    alertH: (c: Where) => `Get new ${c ? `${c.name} ` : ''}jobs by email`,
    counts: (time: string) => `Counts come from live jobs and refresh every 10 minutes. Last update ${time}.`,
    sourcing: 'How we source jobs',
    all: 'All',
    categoriesAria: 'Categories',
    latest: (cat: string | null) => (cat ? `Latest ${cat.toLowerCase()} jobs` : 'Latest remote jobs'),
    empty: "No live jobs here right now. Create an alert and we'll email you when one arrives.",
    seeAll: (n: string) => `See all ${n} jobs`,
    guides: 'Guides for remote workers',
    otherHubs: 'Other country hubs',
    whoH: 'Who can apply to these jobs',
    whoAfrica:
      'Every job here accepts applicants from at least one African country. A job marked "Open to [your country]" names your country in its list. "Africa-wide" accepts anyone living in Africa. "Africa/EMEA" also covers Europe and the Middle East. "Worldwide" accepts anyone.',
    whoCountry: (c: CountryOption) =>
      `Every job here accepts applicants living in ${c.name}. A job marked "Open to ${c.name}" names ${c.name} in its country list. "Africa-wide" accepts any African country. "Worldwide" accepts anyone.`,
    whoApply: "Apply on the employer's or board's own page: Korrect Jobs never charges you to apply.",
    reportLink: 'See the live report on remote jobs open to Africa',
    reportRest: ', with counts by country, field and company.',
    citiesAria: 'Jobs by city',
    citiesH: 'On-site and hybrid jobs by city',
  },
  fr: {
    place: (c: Where) => c?.name ?? 'Afrique',
    h1: (c: Where, cat: string | null) => `${cat ? `Emplois à distance en ${cat.toLowerCase()}` : 'Emplois à distance'} ouverts aux candidats ${c ? c.in : 'en Afrique'}`,
    intro: (c: Where, date: string, total: string, cat: string | null) =>
      `Le ${date}, Korrect Jobs recense ${total} ${cat ? `emplois à distance en ${cat.toLowerCase()}` : 'emplois à distance'} ouverts aux candidats ${c ? c.in : 'des pays africains'}.`,
    usd: (p: number) => `${p} % indiquent un salaire en dollars américains.`,
    top: (a: string, ap: number, b: string, bp: number) => `Les domaines ${a.toLowerCase()} (${ap} %) et ${b.toLowerCase()} (${bp} %) comptent le plus d’offres.`,
    crumbAfrica: 'Emplois à distance en Afrique',
    who: (c: Where) => `les personnes qui vivent ${c ? c.in : 'en Afrique'}`,
    whoTo: (c: Where) => `aux personnes qui vivent ${c ? c.in : 'en Afrique'}`,
    faqCount: (c: Where) => `À combien d’emplois à distance ${COPY.fr.who(c)} peuvent-elles postuler ?`,
    faqCountA: (c: Where, date: string, live: string, week: string) =>
      `Le ${date}, Korrect Jobs recense ${live} emplois à distance ouverts ${COPY.fr.whoTo(c)}, dont ${week} ajoutés ces 7 derniers jours. Le total se met à jour à chaque import, plusieurs fois par jour.`,
    faqFields: (c: Where) => `Quels emplois à distance sont les plus courants pour ${COPY.fr.who(c)} ?`,
    faqFieldsA: (list: string) => `Les domaines les plus courants sont : ${list}. Choisissez un domaine plus haut pour ne voir que ces offres.`,
    fieldCount: (name: string, n: string) => `${name.toLowerCase()} (${n} offres)`,
    faqUsd: 'Ces emplois à distance paient-ils en dollars américains ?',
    faqUsdA: (c: Where, p: number) =>
      `${p} % des emplois à distance ouverts ${COPY.fr.whoTo(c)} indiquent un salaire en dollars américains. Chaque offre affiche son salaire quand l’employeur le donne.`,
    faqFee: 'Dois-je payer pour postuler ?',
    faqFeeA:
      'Non. Korrect Jobs est gratuit pour les candidats, et vous postulez sur la page de l’employeur ou du site d’emploi. Un vrai employeur ne vous demande jamais de payer une formation, du matériel, un visa ou des « frais de dossier ». Signalez toute offre qui le fait.',
    faqAlert: 'Comment recevoir les nouvelles offres par e-mail ?',
    faqAlertA: (c: Where) =>
      `Créez une alerte sur cette page. Vous choisissez des e-mails immédiats, quotidiens ou hebdomadaires avec les nouveaux emplois à distance ouverts ${c ? c.in : 'dans votre pays'}, et chaque e-mail contient un lien de désinscription en un clic.`,
    statLive: (c: Where) => (c ? `emplois à distance ouverts ${c.in}` : 'emplois à distance ouverts aux Africains'),
    statWeek: 'nouveaux ces 7 derniers jours',
    statUsd: 'payés en dollars américains',
    statAfrica: 'ouverts à toute l’Afrique',
    pct: (p: number) => `${p} %`,
    title: (h1: string, total: string) => `${h1} (${total} en ligne) | Korrect Jobs`,
    desc: (intro: string) => `${intro} Chaque offre indique qui peut postuler. Postulez sur l’annonce d’origine, jamais contre paiement.`,
    alertH: (c: Where) => `Recevez les nouvelles offres ${c ? c.in : 'en Afrique'} par e-mail`,
    counts: (time: string) => `Les chiffres viennent des offres en ligne et se mettent à jour toutes les 10 minutes. Dernière mise à jour à ${time}.`,
    sourcing: 'D’où viennent nos offres',
    all: 'Toutes',
    categoriesAria: 'Domaines',
    latest: (cat: string | null) => (cat ? `Dernières offres en ${cat.toLowerCase()}` : 'Derniers emplois à distance'),
    empty: 'Aucune offre en ligne ici pour le moment. Créez une alerte et nous vous écrirons dès qu’une offre arrive.',
    seeAll: (n: string) => `Voir les ${n} offres`,
    guides: 'Guides pour le travail à distance',
    otherHubs: 'Autres pays',
    whoH: 'Qui peut postuler à ces offres',
    whoAfrica:
      'Chaque offre ici accepte les candidats d’au moins un pays africain. Une offre marquée « Ouvert au [votre pays] » cite votre pays dans sa liste. « Toute l’Afrique » accepte toute personne qui vit en Afrique. « Afrique/EMEA » couvre aussi l’Europe et le Moyen-Orient. « Monde entier » accepte tout le monde.',
    whoCountry: (c: CountryOption) =>
      `Chaque offre ici accepte les candidats qui vivent ${c.in}. Une offre marquée « Ouvert ${c.in} » cite ${c.the} dans sa liste de pays. « Toute l’Afrique » accepte tous les pays africains. « Monde entier » accepte tout le monde.`,
    whoApply: 'Postulez sur la page de l’employeur ou du site d’emploi : Korrect Jobs ne vous fait jamais payer pour postuler.',
    reportLink: 'Consultez le rapport en direct sur les emplois à distance ouverts à l’Afrique',
    reportRest: ', avec les chiffres par pays, domaine et entreprise.',
    citiesAria: 'Offres par ville',
    citiesH: 'Offres sur site et hybrides par ville',
  },
} satisfies Record<Locale, unknown>;

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const t = COPY[locale];
  const hub = params.hub ?? '';
  if (!hub.startsWith(PREFIX)) throw data(null, { status: 404 });
  const slug = hub.slice(PREFIX.length);
  const isAfrica = slug === 'africa';
  const found = isAfrica ? null : countryBySlug(slug);
  if (!isAfrica && !found) throw data(null, { status: 404 });
  const cat = params.category ? CATEGORIES.find((c) => c.slug === params.category) : undefined;
  if (params.category && !cat) throw data(null, { status: 404 });
  const country: Where = found ? option(found.iso2, locale) : null;
  const catName = cat ? categoryName(cat.slug, locale) : null;

  const { db, config } = context;
  const stats = isAfrica ? await africaStats(db) : await countryHubStats(db, found!.iso2);
  if (!stats) throw data(null, { status: 404 });
  const visitor = found?.iso2 ?? context.country;
  const query = searchQuerySchema.parse({ country: found?.iso2, workplace: 'remote', category: cat?.slug, limit: '20' });
  const result = await searchJobs(db, query, visitor);
  const now = new Date();
  const jobs = result.items.map((j) => toCard(j, now, locale, visitor));
  const place = t.place(country);
  const total = cat ? (stats.categories.find((c) => c.slug === cat.slug)?.count ?? result.total) : stats.live;
  // The all-Africa page needs enough jobs; a country page also needs jobs that name the country.
  const indexable = (count: number, category?: string) => (found ? hubIndexable(db, found.iso2, count, category) : Promise.resolve(count >= HUB_MIN_JOBS));
  const inGoogle = await indexable(total, cat?.slug);
  const catInGoogle = new Map(await Promise.all(stats.categories.map(async (c) => [c.slug, c.slug !== 'other' && (await indexable(c.count, c.slug))] as const)));
  const origin = config.PUBLIC_URL;
  const path = `/${hub}${cat ? `/${cat.slug}` : ''}`;
  const urls = alternates(origin, path);
  const url = urls[locale];
  const date = formatDay(now, locale);
  const time = formatTime(now, locale);
  const top = stats.categories.filter((c) => c.slug !== 'other').slice(0, 2);
  const pct = (n: number) => (stats.live ? Math.round((n / stats.live) * 100) : 0);
  const n = (v: number) => formatNumber(v, locale);

  const h1 = t.h1(country, catName);
  // AI-SEO: hub pages open with their live count (brief, section 10).
  const intro = [
    t.intro(country, date, n(total), catName),
    !cat && stats.usdShare ? t.usd(stats.usdShare) : '',
    !cat && top.length === 2 ? t.top(categoryName(top[0]!.slug, locale), pct(top[0]!.count), categoryName(top[1]!.slug, locale), pct(top[1]!.count)) : '',
  ]
    .filter(Boolean)
    .join(' ');

  const hubs = (await listedHubs(db)).filter((h) => h.iso2 !== found?.iso2).slice(0, 8);
  const crumbs = [
    { name: UI[locale].home, to: '/' },
    ...(isAfrica ? [] : [{ name: t.crumbAfrica, to: '/remote-jobs-africa' }]),
    ...(cat ? [{ name: isAfrica ? t.crumbAfrica : place, to: `/${hub}` }] : []),
    { name: catName ?? (isAfrica ? t.crumbAfrica : place) },
  ];
  const alertCountry = found?.iso2 ?? context.country;
  const top3 = stats.categories.filter((c) => c.slug !== 'other').slice(0, 3);
  // AI-SEO: questions people ask, answered with today's figures, each answer complete on its own.
  const faq = cat
    ? []
    : [
        { q: t.faqCount(country), a: t.faqCountA(country, date, n(stats.live), n(stats.newThisWeek)) },
        ...(top3.length ? [{ q: t.faqFields(country), a: t.faqFieldsA(top3.map((c) => t.fieldCount(categoryName(c.slug, locale), n(c.count))).join(', ')) }] : []),
        { q: t.faqUsd, a: t.faqUsdA(country, stats.usdShare) },
        { q: t.faqFee, a: t.faqFeeA },
        { q: t.faqAlert, a: t.faqAlertA(country) },
      ];

  return {
    h1,
    intro,
    updated: `${time} WAT`,
    place,
    country,
    hub,
    isAfrica,
    category: cat ? { slug: cat.slug, name: catName! } : null,
    alertCountry,
    stats: [
      { value: n(stats.live), label: t.statLive(country) },
      { value: n(stats.newThisWeek), label: t.statWeek },
      { value: t.pct(stats.usdShare), label: t.statUsd },
      { value: t.pct(stats.africaWideShare), label: t.statAfrica },
    ],
    // Named categories first, "Other" always last.
    cats: stats.categories
      .filter((c) => c.count > 0)
      .sort((a, b) => Number(a.slug === 'other') - Number(b.slug === 'other'))
      // A category page that tells Google not to index it gets a chip that
      // asks Google not to follow the link either and Google spends its visits on pages it can list.
      .map((c) => ({ ...c, name: categoryName(c.slug, locale), indexable: catInGoogle.get(c.slug) ?? false })),
    total,
    jobs,
    more: result.nextCursor ? `/jobs?${new URLSearchParams({ ...(cat ? { category: cat.slug } : {}), ...(isAfrica ? { where: 'africa' } : { country: found!.iso2 }) })}` : null,
    hubs: hubs.map((h) => ({ name: option(h.iso2, locale).name, to: `/remote-jobs-${h.slug}${cat ? `/${cat.slug}` : ''}` })),
    guides: guidesFor(locale).map((g) => ({ title: g.title, to: `/guides/${g.slug}` })),
    faq,
    cities: await (async () => {
      const counts = await cityLocalCounts(db);
      return CITIES.filter((c) => (isAfrica || c.iso2 === found?.iso2) && (counts.get(c.slug) ?? 0) >= CITY_MIN_JOBS).map((c) => ({
        name: cityName(c.slug, c.name, locale),
        slug: c.slug,
        n: counts.get(c.slug) ?? 0,
      }));
    })(),
    crumbs,
    ld: {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'CollectionPage',
          name: h1,
          url,
          inLanguage: locale,
          description: intro,
          dateModified: now.toISOString(),
          mainEntity: { '@type': 'ItemList', numberOfItems: jobs.length, itemListElement: jobs.map((j, i) => ({ '@type': 'ListItem', position: i + 1, url: origin + j.path })) },
        },
        breadcrumbLd(origin, crumbs, url, locale),
        ...(faq.length ? [{ '@type': 'FAQPage', inLanguage: locale, mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }] : []),
      ],
    },
    seo: {
      title: t.title(h1, n(total)),
      description: clip(t.desc(intro)),
      canonical: url,
      alternates: urls,
      locale,
      noindex: !inGoogle,
    },
    adsOk: inGoogle && !cat,
  };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

function AlertBox({ d }: { d: Route.ComponentProps['loaderData'] }) {
  const t = COPY[useLocale()];
  const ui = useUi();
  return (
    <section className="tint">
      <h2>{t.alertH(d.country)}</h2>
      <p>{ui.alertSub}</p>
      <AlertForm scope={{ country: d.alertCountry, category: d.category?.slug }} />
    </section>
  );
}

export default function Hub({ loaderData: d }: Route.ComponentProps) {
  const locale = useLocale();
  const t = COPY[locale];
  const ui = useUi();
  const n = (v: number) => formatNumber(v, locale);
  const base = `/${d.hub}`;
  return (
    <main id="main" className="wrap hub">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      <div className="hub-top">
        <section style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
          <h1>{d.h1}</h1>
          <div className="hub-intro">
            <p className="num">{d.intro}</p>
            <p className="small">
              {t.counts(d.updated)} <Link to="/how-we-source-jobs">{t.sourcing}</Link>
            </p>
          </div>
          {!d.category && (
            <div className="stats">
              {d.stats.map((s) => (
                <div key={s.label}>
                  <div className="v num">{s.value}</div>
                  <div className="l">{s.label}</div>
                </div>
              ))}
            </div>
          )}
        </section>
        <aside className="side hub-alert-top">
          <AlertBox d={d} />
        </aside>
      </div>

      <div className="hub-cols">
        <section aria-labelledby="latest" className="hub-list">
          <nav aria-label={t.categoriesAria} className="cat-chips">
            <Link to={base} aria-current={d.category ? undefined : 'page'} className="press">
              {t.all}
            </Link>
            {d.cats.map((c) => (
              <Link key={c.slug} to={`${base}/${c.slug}`} rel={c.indexable ? undefined : 'nofollow'} aria-current={d.category?.slug === c.slug ? 'page' : undefined} className="press">
                {c.name} <span className="n num">{n(c.count)}</span>
              </Link>
            ))}
          </nav>
          <h2 id="latest">{t.latest(d.category?.name ?? null)}</h2>
          {d.jobs.map((j) => (
            <JobRow key={j.id} job={j} heading="h3" />
          ))}
          {!d.jobs.length && <p className="empty-note">{t.empty}</p>}
          {d.more && (
            <Link to={d.more} className="btn press" style={{ alignSelf: 'flex-start' }}>
              {t.seeAll(n(d.total))}
            </Link>
          )}
        </section>

        <aside className="side">
          <div className="hub-alert-side">
            <AlertBox d={d} />
          </div>
          <section>
            <h2>{t.guides}</h2>
            <ul style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {d.guides.map((g) => (
                <li key={g.to}>
                  <Link to={g.to} style={{ display: 'block', padding: '8px 0', fontWeight: 600, lineHeight: 1.4 }}>
                    {g.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2>{t.otherHubs}</h2>
            <div className="near">
              {d.hubs.map((h) => (
                <Link key={h.to} to={h.to} className="press">
                  {h.name}
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <section className="explain">
        <h2>{t.whoH}</h2>
        <p>
          {d.isAfrica || !d.country ? t.whoAfrica : t.whoCountry(d.country)} {t.whoApply}
        </p>
        <p>
          <Link to="/remote-jobs-africa-report">{t.reportLink}</Link>
          {t.reportRest}
        </p>
      </section>

      {d.cities.length > 0 && (
        <nav className="explain" aria-label={t.citiesAria}>
          <h2>{t.citiesH}</h2>
          <p className="chips">
            {d.cities.map((c) => (
              <Link key={c.slug} to={`/jobs-in-${c.slug}`} className="chip">
                {c.name} <span className="muted">({c.n})</span>
              </Link>
            ))}
          </p>
        </nav>
      )}

      {d.faq.length > 0 && (
        <section className="explain faq" aria-labelledby="faq-h">
          <h2 id="faq-h">{ui.faqTitle}</h2>
          {d.faq.map((f) => (
            <div key={f.q}>
              <h3>{f.q}</h3>
              <p>{f.a}</p>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
