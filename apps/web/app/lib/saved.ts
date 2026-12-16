/** Saved jobs live in this browser only: no account needed. Storage can be missing or full, so every call is guarded. */
export interface SavedJob {
  id: number;
  path: string;
  title: string;
  company: string;
}

const KEY = 'kj_saved';
const EVENT = 'kj-saved';

export function readSaved(): SavedJob[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.slice(0, 200) : [];
  } catch {
    return [];
  }
}

export function toggleSaved(job: SavedJob): boolean {
  const list = readSaved();
  const i = list.findIndex((j) => j.id === job.id);
  if (i >= 0) list.splice(i, 1);
  else list.unshift(job);
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full or blocked: the button simply doesn't stick */
  }
  window.dispatchEvent(new Event(EVENT));
  return i < 0;
}

export function onSavedChange(fn: () => void): () => void {
  window.addEventListener(EVENT, fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener(EVENT, fn);
    window.removeEventListener('storage', fn);
  };
}
