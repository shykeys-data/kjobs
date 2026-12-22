import { useEffect, useState } from 'react';
import { Link, useLocale, useUi } from '../lib/i18n';
import { clearHistory, onHistoryChange, readHistory, signals } from '../lib/history';
import type { CardVM } from '../lib/types';
import { JobRow } from './JobCard';

interface Item {
  job: CardVM;
  reason: string;
}

type State = { kind: 'none' } | { kind: 'loading' } | { kind: 'ready'; items: Item[] };

function query(): string | null {
  const s = signals(readHistory());
  if (!s.terms.length && !s.categories.length) return null;
  const p = new URLSearchParams();
  s.terms.forEach((t) => p.append('t', t));
  s.categories.forEach((c) => p.append('c', c));
  if (s.exclude.length) p.set('x', s.exclude.join(','));
  return p.toString();
}

/**
 * "Recommended for you": jobs that match the visitor's recent searches and the kinds of jobs they open.
 * Built from history kept in this browser. Shows nothing for a first-time visitor.
 */
export function Recommended({ title }: { title?: string }) {
  const ui = useUi();
  const locale = useLocale();
  const [state, setState] = useState<State>({ kind: 'none' });

  useEffect(() => {
    let alive = true;
    const load = () => {
      const qs = query();
      if (!qs) {
        setState({ kind: 'none' });
        return;
      }
      setState((s) => (s.kind === 'ready' ? s : { kind: 'loading' }));
      fetch(`/recommend?${qs}${locale === 'fr' ? '&lang=fr' : ''}`, { headers: { Accept: 'application/json' } })
        .then((r) => (r.ok ? (r.json() as Promise<{ items: Item[] }>) : { items: [] }))
        .then((d) => alive && setState({ kind: 'ready', items: d.items }))
        .catch(() => alive && setState({ kind: 'none' }));
    };
    load();
    const off = onHistoryChange(load);
    return () => {
      alive = false;
      off();
    };
  }, [locale]);

  if (state.kind === 'none' || (state.kind === 'ready' && !state.items.length)) return null;

  return (
    <section className="section recs" aria-labelledby="recs-h">
      <div className="section-head">
        <h2 id="recs-h">{title ?? ui.recsTitle}</h2>
        <button type="button" className="link-btn" onClick={() => clearHistory()}>
          {ui.recsClear}
        </button>
      </div>
      <p className="recs-note">{ui.recsNote}</p>
      {state.kind === 'loading' ? (
        <div className="recs-list" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="job-row skeleton" />
          ))}
        </div>
      ) : (
        <div className="recs-list">
          {state.items.map((r) => (
            <div key={r.job.id} className="rec">
              <div className="rec-why">{r.reason}</div>
              <JobRow job={r.job} heading="h3" />
            </div>
          ))}
          <Link to="/jobs" className="recs-more">
            {ui.recsMore}
          </Link>
        </div>
      )}
    </section>
  );
}
