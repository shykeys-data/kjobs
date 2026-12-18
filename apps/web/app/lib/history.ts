/**
 * Recent searches and viewed jobs, kept in this browser only. They feed "Recommended for you",
 * the "new since your last visit" badge and the alert prompt. Nothing here is sent anywhere
 * except as plain search terms when the browser asks for recommendations.
 * Storage can be missing, full or blocked, so every call is guarded.
 */
export interface SearchEntry {
  q: string;
  category: string;
  at: number;
}

export interface ViewEntry {
  id: number;
  category: string;
  title: string;
  at: number;
}

export interface History {
  searches: SearchEntry[];
  views: ViewEntry[];
  /** Searches made in total, for the alert prompt. */
  searchCount: number;
}

const KEY = 'kj_history';
const VISIT_KEY = 'kj_visit';
const SESSION_KEY = 'kj_session';
const NUDGE_KEY = 'kj_alert_nudge';
const EVENT = 'kj-history';
const MAX_SEARCHES = 10;
const MAX_VIEWS = 30;

const EMPTY: History = { searches: [], views: [], searchCount: 0 };

export function readHistory(): History {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<History> | null;
    if (!v || typeof v !== 'object') return { ...EMPTY };
    return {
      searches: Array.isArray(v.searches) ? v.searches.slice(0, MAX_SEARCHES) : [],
      views: Array.isArray(v.views) ? v.views.slice(0, MAX_VIEWS) : [],
      searchCount: typeof v.searchCount === 'number' ? v.searchCount : 0,
    };
  } catch {
    return { ...EMPTY };
  }
}

function write(h: History) {
  try {
    localStorage.setItem(KEY, JSON.stringify(h));
  } catch {
    /* storage blocked: recommendations just stay empty */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function recordSearch(q: string, category: string): History {
  const h = readHistory();
  const term = q.trim().slice(0, 100);
  if (!term && !category) return h;
  const same = (s: SearchEntry) => s.q.toLowerCase() === term.toLowerCase() && s.category === category;
  const isRepeat = h.searches[0] && same(h.searches[0]);
  h.searches = [{ q: term, category, at: Date.now() }, ...h.searches.filter((s) => !same(s))].slice(0, MAX_SEARCHES);
  if (!isRepeat) h.searchCount += 1;
  write(h);
  return h;
}

export function recordView(id: number, category: string, title: string) {
  const h = readHistory();
  h.views = [{ id, category, title: title.slice(0, 120), at: Date.now() }, ...h.views.filter((v) => v.id !== id)].slice(0, MAX_VIEWS);
  write(h);
}

export function clearHistory() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function onHistoryChange(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener('storage', fn);
  };
}

/**
 * The time of the visitor's previous visit, or null on a first visit.
 * A visit starts when a tab opens the site fresh; later page views in the same tab keep the same answer.
 */
export function previousVisit(): number | null {
  try {
    const kept = sessionStorage.getItem(SESSION_KEY);
    if (kept !== null) return kept === '' ? null : Number(kept);
    const last = localStorage.getItem(VISIT_KEY);
    const prev = last ? Number(last) : null;
    sessionStorage.setItem(SESSION_KEY, prev ? String(prev) : '');
    localStorage.setItem(VISIT_KEY, String(Date.now()));
    return prev && Number.isFinite(prev) ? prev : null;
  } catch {
    return null;
  }
}

/** The alert prompt shows once a visitor has run two different searches, until they act on it. */
export function shouldNudgeAlert(h: History): boolean {
  if (h.searchCount < 2) return false;
  try {
    return localStorage.getItem(NUDGE_KEY) === null;
  } catch {
    return false;
  }
}

export function closeAlertNudge(reason: 'dismissed' | 'created') {
  try {
    localStorage.setItem(NUDGE_KEY, reason);
  } catch {
    /* ignore */
  }
}

/** What to ask the server for: the two most recent search terms and the two categories seen most. */
export function signals(h: History): { terms: string[]; categories: string[]; exclude: number[] } {
  const terms = [...new Set(h.searches.map((s) => s.q).filter(Boolean))].slice(0, 2);
  const score = new Map<string, number>();
  for (const s of h.searches) if (s.category) score.set(s.category, (score.get(s.category) ?? 0) + 2);
  for (const v of h.views) if (v.category) score.set(v.category, (score.get(v.category) ?? 0) + 1);
  const categories = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).slice(0, 2);
  return { terms, categories, exclude: h.views.slice(0, 20).map((v) => v.id) };
}
