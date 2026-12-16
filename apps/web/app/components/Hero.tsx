import { useEffect, useRef, useState } from 'react';
import { Form, Link } from 'react-router';
import type { CardVM, CountryOption } from '../lib/types';
import { Badge } from './Badge';
import { Mark } from './Mark';

const SLIDES = [
  'Each job says which African countries can apply, so you only see jobs you can actually get.',
  'Every job links to the page it was first posted on. You apply there, never through us, and never for a fee.',
  'New jobs arrive every few hours, checked for scam signs before anyone sees them.',
];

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
            Find remote jobs{' '}
            <span className="nowrap">
              <span className="ul">open to you</span>,
            </span>{' '}
            wherever you live in Africa.
          </h1>
          <div className="slides">
            {SLIDES.map((text, i) => (
              <p key={i} aria-hidden={i !== slide} data-pos={i === slide ? 'now' : i < slide ? 'before' : 'after'}>
                {text}
              </p>
            ))}
          </div>
          <div role="group" aria-label="Messages" className="dots">
            {SLIDES.map((_, i) => (
              <button key={i} type="button" aria-label={`Show message ${i + 1} of ${SLIDES.length}`} aria-pressed={i === slide} onClick={() => setSlide(i)}>
                <span />
              </button>
            ))}
          </div>
          <Form method="get" action="/jobs" role="search" className="hero-search">
            <label className="what">
              What
              <input type="search" name="q" enterKeyHint="search" autoComplete="off" placeholder="Job title, skill or company…" maxLength={100} />
            </label>
            <label className="where">
              Where
              <select name="where" defaultValue="open">
                <option value="open">Remote, open to {country.name}</option>
                <option value="africa">Remote, Africa-wide</option>
                <option value="worldwide">Remote, worldwide</option>
                <option value="onsite">On-site in {country.name}</option>
              </select>
            </label>
            <button type="submit" className="btn btn-primary press cta">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              Search jobs
            </button>
          </Form>
          <div className="popular">
            <span>Popular:</span>
            {popular.map((p) => (
              <Link key={p.to} to={p.to} className="press chip">
                {p.name}
              </Link>
            ))}
          </div>
        </div>
        {n > 0 && (
          <aside aria-label="Jobs arriving now" className="ticker">
            <div className="live-line">
              <span className="live" aria-hidden="true" />
              <span>
                Live · <span className="num">{liveCount.toLocaleString('en-US')}</span> new jobs open to {country.name} today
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
                      via {t.source} · {t.posted}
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
