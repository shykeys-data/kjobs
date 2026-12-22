import { useEffect, useRef, useState } from 'react';
import type { CardVM, CountryOption } from '../lib/types';
import { Form, Link, useLocale } from '../lib/i18n';
import { formatNumber, type Locale } from '@kjobs/shared';
import { Badge } from './Badge';
import { Mark } from './Mark';

const COPY = {
  en: {
    slides: [
      'Each job says which African countries can apply, so you only see jobs you can actually get.',
      'Every job links to the page it was first posted on. You apply there, never through us, and never for a fee.',
      'New jobs arrive every few hours, checked for scam signs before anyone sees them.',
    ],
    h1a: 'Find remote jobs',
    h1b: 'open to you',
    h1c: 'wherever you live in Africa.',
    messages: 'Messages',
    show: (i: number, n: number) => `Show message ${i} of ${n}`,
    what: 'What',
    placeholder: 'Job title, skill or company…',
    where: 'Where',
    open: (c: CountryOption) => `Remote, open to ${c.name}`,
    africa: 'Remote, Africa-wide',
    worldwide: 'Remote, worldwide',
    onsite: (c: CountryOption) => `On-site in ${c.name}`,
    search: 'Search jobs',
    popular: 'Popular:',
    tickerAria: 'Jobs arriving now',
    live: 'Live',
    newToday: (c: CountryOption) => `new jobs open to ${c.name} today`,
    via: (s: string) => `via ${s}`,
  },
  fr: {
    slides: [
      'Chaque offre indique les pays africains qui peuvent postuler. Vous ne voyez que les offres accessibles.',
      'Chaque offre renvoie à la page où elle a été publiée. Vous postulez là-bas, jamais chez nous, et jamais contre paiement.',
      'De nouvelles offres arrivent toutes les quelques heures, vérifiées contre les arnaques avant d’être publiées.',
    ],
    h1a: 'Trouvez des emplois à distance',
    h1b: 'ouverts à vous',
    h1c: 'où que vous viviez en Afrique.',
    messages: 'Messages',
    show: (i: number, n: number) => `Afficher le message ${i} sur ${n}`,
    what: 'Quoi',
    placeholder: 'Poste, compétence ou entreprise…',
    where: 'Où',
    open: (c: CountryOption) => `À distance, ouvert ${c.in}`,
    africa: 'À distance, toute l’Afrique',
    worldwide: 'À distance, monde entier',
    onsite: (c: CountryOption) => `Sur site ${c.in}`,
    search: 'Chercher',
    popular: 'Populaire :',
    tickerAria: 'Offres qui arrivent',
    live: 'En direct',
    newToday: (c: CountryOption) => `nouvelles offres ouvertes ${c.in} aujourd’hui`,
    via: (s: string) => `via ${s}`,
  },
} satisfies Record<Locale, unknown>;

interface Props {
  country: CountryOption;
  liveCount: number;
  ticker: CardVM[];
  popular: { name: string; to: string }[];
}

/**
 * Home hero (mockup Main). Messages rotate every 5 s and the job ticker every 3.5 s,
 * offset by half a beat so they never change together. Both pause on hover, on focus,
 * in a background tab, and stay still for people who ask for reduced motion.
 */
export function Hero({ country, liveCount, ticker, popular }: Props) {
  const locale = useLocale();
  const tx = COPY[locale];
  const SLIDES = tx.slides;
  const [slide, setSlide] = useState(0);
  const [tick, setTick] = useState(0);
  const paused = useRef(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const idle = () => paused.current || document.hidden;
    const t1 = setInterval(() => !idle() && setSlide((s) => (s + 1) % SLIDES.length), 5000);
    let t2: ReturnType<typeof setInterval> | undefined;
    const t0 = setTimeout(() => {
      t2 = setInterval(() => !idle() && setTick((t) => t + 1), 3500);
    }, 1750);
    return () => {
      clearInterval(t1);
      clearTimeout(t0);
      if (t2) clearInterval(t2);
    };
  }, []);

  const pause = () => (paused.current = true);
  const resume = () => (paused.current = false);
  const n = ticker.length;
  const current = n ? tick % n : 0;

  return (
    <section className="hero" onMouseEnter={pause} onMouseLeave={resume} onFocus={pause} onBlur={resume}>
      <div className="backdrop drift" aria-hidden="true" />
      <div className="shade" aria-hidden="true" />
      <div className="wrap inner">
        <div className="lead">
          <h1>
            {tx.h1a}{' '}
            <span className="nowrap">
              <span className="ul">{tx.h1b}</span>,
            </span>{' '}
            {tx.h1c}
          </h1>
          <div className="slides">
            {SLIDES.map((text, i) => (
              <p key={i} aria-hidden={i !== slide} data-pos={i === slide ? 'now' : i < slide ? 'before' : 'after'}>
                {text}
              </p>
            ))}
          </div>
          <div role="group" aria-label={tx.messages} className="dots">
            {SLIDES.map((_, i) => (
              <button key={i} type="button" aria-label={tx.show(i + 1, SLIDES.length)} aria-pressed={i === slide} onClick={() => setSlide(i)}>
                <span />
              </button>
            ))}
          </div>
          <Form method="get" action="/jobs" role="search" className="hero-search">
            <label className="what">
              {tx.what}
              <input type="search" name="q" enterKeyHint="search" autoComplete="off" placeholder={tx.placeholder} maxLength={100} />
            </label>
            <label className="where">
              {tx.where}
              <select name="where" defaultValue="open">
                <option value="open">{tx.open(country)}</option>
                <option value="africa">{tx.africa}</option>
                <option value="worldwide">{tx.worldwide}</option>
                <option value="onsite">{tx.onsite(country)}</option>
              </select>
            </label>
            <button type="submit" className="btn btn-primary press cta">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              {tx.search}
            </button>
          </Form>
          <div className="popular">
            <span>{tx.popular}</span>
            {popular.map((p) => (
              <Link key={p.to} to={p.to} className="press chip">
                {p.name}
              </Link>
            ))}
          </div>
        </div>
        {n > 0 && (
          <aside aria-label={tx.tickerAria} className="ticker">
            <div className="live-line">
              <span className="live" aria-hidden="true" />
              <span>
                {tx.live} · <span className="num">{formatNumber(liveCount, locale)}</span> {tx.newToday(country)}
              </span>
            </div>
            <div className="stack">
              {ticker.map((t, i) => {
                const d = (i - current + n) % n;
                return (
                  <Link
                    key={t.id}
                    to={t.path}
                    className="tick"
                    aria-hidden={d !== 0}
                    tabIndex={d === 0 ? 0 : -1}
                    data-pos={d === 0 ? 'now' : d === n - 1 ? 'prev' : 'next'}
                  >
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      <Mark job={t} size={40} />
                      <div style={{ minWidth: 0 }}>
                        <div className="clamp2" style={{ fontWeight: 700, overflowWrap: 'anywhere' }}>
                          {t.title}
                        </div>
                        <div style={{ fontSize: 14, color: '#475569' }}>{t.company}</div>
                      </div>
                    </div>
                    <div className="tags">
                      <Badge badge={t.badge} />
                      <span className="num" style={{ fontWeight: 600 }}>
                        {t.salary}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: '#475569' }}>
                      {COPY[locale].via(t.source)} · {t.posted}
                    </div>
                  </Link>
                );
              })}
            </div>
            <div className="shelf" aria-hidden="true" />
          </aside>
        )}
      </div>
    </section>
  );
}
