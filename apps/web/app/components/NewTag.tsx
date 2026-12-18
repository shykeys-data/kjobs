import { useEffect, useState } from 'react';
import { previousVisit } from '../lib/history';

let cached: number | null | undefined;

/** The previous visit's time, read once per page load in the browser. Null on the server and on a first visit. */
export function useLastVisit(): number | null {
  const [v, setV] = useState<number | null>(null);
  useEffect(() => {
    if (cached === undefined) cached = previousVisit();
    setV(cached);
  }, []);
  return v;
}

export function isNewSince(addedIso: string, since: number | null): boolean {
  return since !== null && Date.parse(addedIso) > since;
}

/** Small "New" pill on jobs added since the visitor last came. Renders nothing until the browser knows. */
export function NewTag({ addedIso }: { addedIso: string }) {
  const since = useLastVisit();
  if (!isNewSince(addedIso, since)) return null;
  return (
    <span className="new-tag" title="Added since your last visit">
      New<span className="sr-only"> since your last visit</span>
    </span>
  );
}

/** "5 new jobs since your last visit", or nothing. */
export function NewSinceLine({ addedIsos }: { addedIsos: string[] }) {
  const since = useLastVisit();
  const n = addedIsos.filter((a) => isNewSince(a, since)).length;
  if (!n) return null;
  return (
    <span className="new-since">
      <span className="new-tag">New</span> {n} {n === 1 ? 'job' : 'jobs'} since your last visit
    </span>
  );
}
