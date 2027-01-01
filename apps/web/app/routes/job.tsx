import { useEffect, useState } from 'react';
import { data, redirect, useFetcher } from 'react-router';
import type { Route } from './+types/job';
import { createReport, getJob, similarJobs, similarJobsSmart } from '@kjobs/core';
import { CATEGORIES, EMPLOYMENT_LABELS, badgeLabel, categoryName, countryIn, countryName, formatDay, formatSalaryIn, idFromJobSlug, reportCreateSchema, timeAgoIn, withLocale, type Locale } from '@kjobs/shared';
import { Link, alternates, requestLocale, useLocale } from '../lib/i18n';
import { UI } from '../lib/ui';
import type { CountryOption } from '../lib/types';
import { Breadcrumbs, breadcrumbLd } from '../components/Breadcrumbs';
import { Badge, VerifiedTag } from '../components/Badge';
import { JsonLd } from '../components/JsonLd';
import { Mark } from '../components/Mark';
import { SaveWide } from '../components/SaveButton';
import { jobPostingLd } from '../lib/jobld.server';
import { option } from '../lib/queries.server';
import { clip, listAnd, seoMeta } from '../lib/seo';
import { applyVia, initialOf, poweredBy, logoColour, placeOf, sourceLabel, toCard } from '../lib/view.server';
import { ApplyButton } from '../components/ApplyButton';
import { ShareIcons } from '../components/ShareIcons';
import { recordView } from '../lib/history';
import { AdSlot } from '../components/AdSlot';

const GONE_AFTER_DAYS = 90;

/** "Nigeria, Kenya and Ghana" / "Nigeria, Kenya et Ghana" */
const and = (items: string[], locale: Locale) => (locale === 'fr' ? (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`) : listAnd(items));

const COPY = {
  en: {
    whoCountries: (remote: boolean, list: string, _isos: string[]) => `${remote ? 'open to applicants in' : 'based in'} ${list}`,
    whoAfrica: 'open to applicants anywhere in Africa',
    whoEmea: 'open to applicants in Africa, Europe and the Middle East',
    whoWorld: 'open to applicants worldwide',
    lede: (company: string, remote: boolean, title: string, who: string, type: string, day: string, src: string) =>
      `${company} is hiring ${remote ? 'a remote' : 'a'} ${title}${who ? ` ${who}` : ''}; ${type.toLowerCase()}, posted ${day}, source: ${src}.`,
    tagOne: (name: string) => `Remote, Open to ${name}`,
    tagWorld: 'Remote, Worldwide',
    tagAfrica: 'Remote, Open to Africa',
    crumbRemote: 'Remote jobs',
    crumbJobs: 'Jobs',
    title: (title: string, tag: string, company: string) => `${title} (${tag}) at ${company} | Korrect Jobs`,
    gone: 'This job no longer exists.',
    pick: 'Pick what is wrong with this job.',
    tooMany: 'You have sent several reports in the last hour. Try again later.',
    thanks: 'Thanks. A moderator will review this job.',
    less: 'Show less',
    full: 'Show the full description',
    report: 'Report this job',
    wrong: 'What is wrong?',
    rFee: 'They asked me to pay',
    rScam: 'Fake company or job',
    rClosed: 'Job has closed',
    rCountry: 'Wrong "who can apply" tag',
    rDup: 'Posted twice',
    rOther: 'Something else',
    details: 'Details (optional)',
    sending: 'Sending…',
    send: 'Send report',
    closed: 'This job has closed. Similar open jobs are listed below.',
    hiresIn: (company: string, list: string, _isos: string[]) => `${company} hires in ${list}. `,
    anyAfrica: 'Anyone living in an African country can apply. ',
    emea: 'Open to people in Africa, Europe and the Middle East. ',
    world: 'Open to people living anywhere. ',
    seeOpen: (c: CountryOption) => `See jobs open to ${c.name}`,
    salary: 'Salary',
    type: 'Type',
    location: 'Location',
    posted: 'Posted',
    about: 'About the job',
    summary: 'Summary',
    fullH: 'Full description',
    fullOn: (board: string) => `The full description is on ${board}, the site where this job was listed.`,
    readOn: (board: string) => `Read the full description on ${board}`,
    englishNote: '',
    warnT: 'Legitimate employers never ask you to pay.',
    warnP: 'No fees for training, equipment, visas or "processing". If anyone asks, stop and tell us.',
    similar: 'Similar jobs',
    source: 'Source:',
    seeListing: (board: string) => `see the listing on ${board}`,
    applyThere: '. You apply on their site. Korrect Jobs never collects applications or fees for this job.',
    seeOpenJobs: 'See open jobs',
    imported: (when: string) => `Imported ${when}`,
    checked: (when: string) => ` · last checked ${when}`,
    share: 'Share this job',
    shareText: (title: string, company: string) => `${title} at ${company}`,
  },
  fr: {
    whoCountries: (remote: boolean, list: string, isos: string[]) =>
      isos.length === 1 ? `${remote ? 'ouvert aux candidats' : 'basé'} ${countryIn(isos[0]!, 'fr')}` : `${remote ? 'ouvert aux candidats de ces pays' : 'basé dans l’un de ces pays'} : ${list}`,
    whoAfrica: 'ouvert aux candidats de toute l’Afrique',
    whoEmea: 'ouvert aux candidats d’Afrique, d’Europe et du Moyen-Orient',
    whoWorld: 'ouvert aux candidats du monde entier',
    lede: (company: string, remote: boolean, title: string, who: string, type: string, day: string, src: string) =>
      `${company} recrute pour un poste de ${title}${remote ? ' à distance' : ''}${who ? `, ${who}` : ''} ; ${type.toLowerCase()}, publié le ${day}, source : ${src}.`,
    tagOne: (name: string) => `À distance, ouvert ${name}`,
    tagWorld: 'À distance, monde entier',
    tagAfrica: 'À distance, ouvert à l’Afrique',
    crumbRemote: 'Emplois à distance',
    crumbJobs: 'Offres',
    title: (title: string, tag: string, company: string) => `${title} (${tag}) chez ${company} | Korrect Jobs`,
    gone: 'Cette offre n’existe plus.',
    pick: 'Choisissez le problème de cette offre.',
    tooMany: 'Vous avez envoyé plusieurs signalements dans l’heure. Réessayez plus tard.',
    thanks: 'Merci. Un modérateur va examiner cette offre.',
    less: 'Afficher moins',
    full: 'Afficher toute la description',
    report: 'Signaler cette offre',
    wrong: 'Quel est le problème ?',
    rFee: 'On m’a demandé de payer',
    rScam: 'Fausse entreprise ou fausse offre',
    rClosed: 'L’offre est fermée',
    rCountry: 'Étiquette « qui peut postuler » erronée',
    rDup: 'Publiée deux fois',
    rOther: 'Autre chose',
    details: 'Détails (facultatif)',
    sending: 'Envoi…',
    send: 'Envoyer le signalement',
    closed: 'Cette offre est fermée. Des offres semblables encore ouvertes sont listées plus bas.',
    hiresIn: (company: string, list: string, isos: string[]) => (isos.length === 1 ? `${company} recrute ${countryIn(isos[0]!, 'fr')}. ` : `${company} recrute dans ces pays : ${list}. `),
    anyAfrica: 'Toute personne qui vit dans un pays africain peut postuler. ',
    emea: 'Ouvert aux personnes en Afrique, en Europe et au Moyen-Orient. ',
    world: 'Ouvert aux personnes qui vivent n’importe où. ',
    seeOpen: (c: CountryOption) => `Voir les offres ouvertes ${c.in}`,
    salary: 'Salaire',
    type: 'Contrat',
    location: 'Lieu',
    posted: 'Publiée le',
    about: 'À propos du poste',
    summary: 'Résumé',
    fullH: 'Description complète',
    fullOn: (board: string) => `La description complète se trouve sur ${board}, le site où l’offre a été publiée.`,
    readOn: (board: string) => `Lire la description complète sur ${board}`,
    englishNote: 'Nous affichons l’annonce dans la langue de l’employeur, souvent l’anglais, pour ne rien changer à ses conditions.',
    warnT: 'Un vrai employeur ne vous demande jamais de payer.',
    warnP: 'Aucuns frais de formation, de matériel, de visa ou de « dossier ». Si quelqu’un vous en demande, arrêtez et prévenez-nous.',
    similar: 'Offres semblables',
    source: 'Source :',
    seeListing: (board: string) => `voir l’annonce sur ${board}`,
    applyThere: '. Vous postulez sur leur site. Korrect Jobs ne collecte jamais de candidatures ni de frais pour cette offre.',
    seeOpenJobs: 'Voir les offres ouvertes',
    imported: (when: string) => `Importée ${when}`,
    checked: (when: string) => ` · vérifiée ${when}`,
    share: 'Partager cette offre',
    shareText: (title: string, company: string) => `${title} chez ${company}`,
  },
} satisfies Record<Locale, unknown>;

export async function loader({ request, params, context }: Route.LoaderArgs) {
  const locale = requestLocale(request);
  const t = COPY[locale];
  const id = idFromJobSlug(params.slug);
  if (!id) throw data(null, { status: 404 });
  const job = await getJob(context.db, id, context.country);
  if (!job || job.status === 'pending' || job.status === 'rejected') throw data(null, { status: 404 });
  if (job.path !== `/job/${params.slug}`) throw redirect(withLocale(job.path, locale), 301);
  const closed = job.status === 'closed';
  if (closed && job.closedAt && Date.now() - Date.parse(job.closedAt) > GONE_AFTER_DAYS * 86_400_000) throw data(null, { status: 410 });

  const origin = context.config.PUBLIC_URL;
  // French job pages point Google to the English page: the post itself is in the employer's language,
  // so only the buttons differ (plan: "Job pages are the exception"). Job markup stays on the English page.
  const url = origin + job.path;
  const now = new Date();
  const day = (iso: string) => formatDay(new Date(iso), locale);
  const visitor = option(context.country, locale);
  // Similar by meaning (job embeddings) when available; otherwise newest in the same field.
  const want = closed ? 6 : 4;
  const similarFound = await similarJobsSmart(context.db, job, context.country, want, async (exclude) =>
    (await similarJobs(context.db, job, context.country, want + exclude.length)).filter((j) => !exclude.includes(j.id)),
  );
  const similar = similarFound.items.map((j) => toCard(j, now, locale, context.country));
  const cat = CATEGORIES.find((c) => c.slug === job.categorySlug);
  const names = job.countries.map((c) => countryName(c, locale));
  const remote = job.workplace === 'REMOTE';
  const who =
    job.eligibility === 'COUNTRIES'
      ? names.length
        ? t.whoCountries(remote, and(names, locale), job.countries)
        : ''
      : job.eligibility === 'AFRICA'
        ? t.whoAfrica
        : job.eligibility === 'EMEA'
          ? t.whoEmea
          : t.whoWorld;
  const type = (job.employmentType && EMPLOYMENT_LABELS[locale][job.employmentType]) || EMPLOYMENT_LABELS[locale].full_time!;
  const src = sourceLabel(job, locale);
  // AI-SEO: the first sentence answers the question on its own (brief, section 10).
  const lede = t.lede(job.company.name, remote, job.title, who, type, day(job.postedAt), src);
  const one = job.countries[0];
  const whereTag = remote
    ? job.eligibility === 'COUNTRIES' && one && job.countries.length === 1
      ? t.tagOne(locale === 'fr' ? countryIn(one, 'fr') : countryName(one, 'en'))
      : job.eligibility === 'WORLDWIDE'
        ? t.tagWorld
        : t.tagAfrica
    : placeOf(job, locale);
  const crumbs = [
    { name: UI[locale].home, to: '/' },
    { name: remote ? t.crumbRemote : t.crumbJobs, to: remote ? '/remote-jobs-africa' : '/jobs?where=onsite' },
    ...(cat && remote ? [{ name: categoryName(cat.slug, locale), to: `/remote-jobs-africa/${cat.slug}` }] : []),
    { name: job.title },
  ];
  const posting = closed || locale !== 'en' ? null : jobPostingLd(job, url);
  const pageUrl = alternates(origin, job.path)[locale];
  const isBoard = job.source.tier === 'C';
  const boardName = job.source.credit ?? job.source.name;

  return {
    job: {
      id: job.id,
      categorySlug: job.categorySlug,
      path: job.path,
      title: job.title,
      company: job.company.name,
      companyPath: `/company/${job.company.slug}`,
      verified: job.company.verified,
      initial: initialOf(job.company.name),
      logoBg: logoColour(job.company.name),
      logoUrl: job.company.logoUrl,
      badge: locale === 'en' ? job.badge : { ...job.badge, label: badgeLabel(job.badge.tone, context.country, locale) },
      eligibility: job.eligibility,
      countries: names,
      countryIsos: job.countries,
      openToVisitor: job.badge.tone !== 'closed',
      salary: locale === 'en' ? job.salaryText : formatSalaryIn(job.salary.min, job.salary.max, job.salary.currency, job.salary.period, locale),
      type,
      place: placeOf(job, locale),
      posted: timeAgoIn(job.postedAt, locale, now),
      postedIso: job.postedAt,
      postedDay: day(job.postedAt),
      imported: timeAgoIn(job.importedAt, locale, now),
      checked: job.checkedAt ? timeAgoIn(job.checkedAt, locale, now) : null,
      source: src,
      via: applyVia(job, locale),
      poweredBy: poweredBy(job),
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
    // Ads only where the whole job description is on the page; a board's short summary gets none.
    adsOk: !closed && !isBoard && job.descriptionHtml.replace(/<[^>]+>/g, '').length >= 600,
    similar,
    crumbs,
    ld: { '@context': 'https://schema.org', '@graph': [...(posting ? [posting] : []), breadcrumbLd(origin, crumbs, pageUrl, locale)] },
    shareUrl: pageUrl,
    shareText: t.shareText(job.title, job.company.name),
    seo: {
      title: t.title(job.title, whereTag, job.company.name),
      description: clip(lede),
      canonical: url,
      locale,
      // A listing with almost no text of its own (Jobgether gives no description) stays out of search results.
      noindex: closed || (!job.allowSitemap && job.descriptionHtml.replace(/<[^>]+>/g, '').length < 250),
    },
  };
}

export async function action({ request, params, context }: Route.ActionArgs) {
  const t = COPY[requestLocale(request)];
  const id = idFromJobSlug(params.slug);
  if (!id) return data({ ok: false, message: t.gone }, { status: 404 });
  const parsed = reportCreateSchema.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) return data({ ok: false, message: t.pick }, { status: 400 });
  const r = await createReport(context.db, id, parsed.data, context.ip, context.config.APP_SECRET);
  if (r === 'rate_limited') return data({ ok: false, message: t.tooMany }, { status: 429 });
  if (r === 'not_found') return data({ ok: false, message: t.gone }, { status: 404 });
  return { ok: true, message: t.thanks };
}

export const meta: Route.MetaFunction = ({ data }) => seoMeta(data?.seo);

/** The whole description is in the HTML for search engines; long ones are folded until asked for. */
function Description({ html }: { html: string }) {
  const t = COPY[useLocale()];
  const [open, setOpen] = useState(false);
  const long = html.length > 2400;
  return (
    <>
      {t.englishNote && <p className="small">{t.englishNote}</p>}
      <div className={long && !open ? 'prose desc-clip' : 'prose'} id="job-desc" dir="auto" dangerouslySetInnerHTML={{ __html: html }} />
      {long && (
        <button type="button" className="link-btn" aria-expanded={open} aria-controls="job-desc" onClick={() => setOpen(!open)} style={{ alignSelf: 'flex-start', minHeight: 44 }}>
          {open ? t.less : t.full}
        </button>
      )}
      <noscript>
        <style>{'.desc-clip{max-height:none}.desc-clip::after{display:none}'}</style>
      </noscript>
    </>
  );
}

function ReportBox() {
  const t = COPY[useLocale()];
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
        {t.report}
      </summary>
      <f.Form method="post" style={{ marginTop: 12 }}>
        <label className="field">
          {t.wrong}
          <select name="reason" defaultValue="fee_requested">
            <option value="fee_requested">{t.rFee}</option>
            <option value="scam">{t.rScam}</option>
            <option value="closed">{t.rClosed}</option>
            <option value="wrong_country">{t.rCountry}</option>
            <option value="duplicate">{t.rDup}</option>
            <option value="other">{t.rOther}</option>
          </select>
        </label>
        <label className="field">
          {t.details}
          <textarea name="detail" rows={3} maxLength={1000} />
        </label>
        {f.data && !f.data.ok && (
          <p role="alert" className="notice-err" style={{ margin: 0 }}>
            {f.data.message}
          </p>
        )}
        <button type="submit" className="btn btn-dark press" style={{ alignSelf: 'flex-start' }} disabled={f.state !== 'idle'}>
          {f.state !== 'idle' ? t.sending : t.send}
        </button>
      </f.Form>
    </details>
  );
}

export default function Job({ loaderData: d }: Route.ComponentProps) {
  const locale = useLocale();
  const t = COPY[locale];
  const j = d.job;
  const whoClass = j.eligibility === 'COUNTRIES' ? (j.openToVisitor ? 'who-open' : 'who-closed') : 'who-neutral';
  const text = d.shareText;
  // Remember the job on this device so recommendations can learn what the visitor opens.
  useEffect(() => {
    if (!j.closed) recordView(j.id, j.categorySlug, j.title);
  }, [j.id, j.categorySlug, j.title, j.closed]);
  return (
    <div className="wrap job-page">
      <JsonLd data={d.ld} />
      <Breadcrumbs items={d.crumbs} />
      {j.closed && (
        <div role="status" className="closed-note">
          {t.closed}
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
                {j.eligibility === 'COUNTRIES' && j.countries.length > 0 && t.hiresIn(j.company, and(j.countries, locale), j.countryIsos)}
                {j.eligibility === 'AFRICA' && t.anyAfrica}
                {j.eligibility === 'EMEA' && t.emea}
                {j.eligibility === 'WORLDWIDE' && t.world}
                {!j.openToVisitor && (
                  <Link to={`/remote-jobs-${d.visitor.slug}`} style={{ color: 'inherit', textDecoration: 'underline' }}>
                    {t.seeOpen(d.visitor)}
                  </Link>
                )}
              </span>
            </div>
            <dl className="facts">
              <div>
                <dt>{t.salary}</dt>
                <dd className="num">{j.salary}</dd>
              </div>
              <div>
                <dt>{t.type}</dt>
                <dd>{j.type}</dd>
              </div>
              <div>
                <dt>{t.location}</dt>
                <dd>{j.place}</dd>
              </div>
              <div>
                <dt>{t.posted}</dt>
                <dd>
                  <time dateTime={j.postedIso}>{j.postedDay}</time>
                </dd>
              </div>
            </dl>
          </section>

          <section className="box">
            {j.descriptionHtml ? (
              <>
                <h2>{t.about}</h2>
                <Description html={j.descriptionHtml} />
              </>
            ) : (
              <>
                <h2>{t.summary}</h2>
                <p className="lede" style={{ fontSize: 16 }}>
                  {j.excerpt}
                </p>
                <h2>{t.fullH}</h2>
                <p style={{ margin: 0, color: '#334155' }}>{t.fullOn(j.boardName)}</p>
                {j.sourceUrl && (
                  <a href={j.sourceUrl} rel="noopener" target="_blank" style={{ alignSelf: 'flex-start', fontWeight: 600 }}>
                    {t.readOn(j.boardName)}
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
              {t.warnT}
            </div>
            <p>{t.warnP}</p>
            <ReportBox />
          </section>

          {/* AdSense: no ads beside job text copied from another site (Google's replicated content policy).
              Only jobs that employers post on Korrect Jobs itself carry an ad. */}
          {d.adsOk && j.isEmployerPost && <AdSlot placement="job" />}

          {d.similar.length > 0 && (
            <section className="similar">
              <h2 className="display" style={{ margin: 0, fontSize: 22 }}>
                {t.similar}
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
              {t.source} <strong style={{ color: '#042B52' }}>{j.source}</strong>
              {j.isBoard && j.sourceUrl && (
                <>
                  {' '}
                      (<a href={j.sourceUrl} target="_blank" rel="noopener">
                    {t.seeListing(j.boardName)}
                  </a>
                  )
                </>
              )}
              {t.applyThere}
            </div>
            {j.poweredBy && (
              <a className="powered-by" href={j.poweredBy.href} target="_blank" rel="noopener">
                {j.poweredBy.text}
              </a>
            )}
            {j.applyHref ? (
              <ApplyButton href={j.applyHref} company={j.company} via={j.via} email={j.applyIsEmail} />
            ) : (
              <Link to="/remote-jobs-africa" className="btn">
                {t.seeOpenJobs}
              </Link>
            )}
            <SaveWide job={{ id: j.id, path: j.path, title: j.title, company: j.company }} />
            <div className="small">
              {t.imported(j.imported)}
              {j.checked && t.checked(j.checked)}
            </div>
          </div>
          <div className="box">
            <div style={{ fontWeight: 700 }}>{t.share}</div>
            <ShareIcons url={d.shareUrl} text={text} />
          </div>
        </aside>
      </div>
      {j.applyHref && (
        <div className="apply-bar">
          <ApplyButton href={j.applyHref} company={j.company} via={j.via} email={j.applyIsEmail} />
        </div>
      )}
    </div>
  );
}
