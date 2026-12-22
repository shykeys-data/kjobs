import { useEffect, useState } from 'react';
import { useUi } from '../lib/i18n';
import { onSavedChange, readSaved, toggleSaved, type SavedJob } from '../lib/saved';

function useSaved(id: number): boolean {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    const sync = () => setSaved(readSaved().some((j) => j.id === id));
    sync();
    return onSavedChange(sync);
  }, [id]);
  return saved;
}

/** Bookmark icon on result rows. */
export function SaveIcon({ job }: { job: SavedJob }) {
  const saved = useSaved(job.id);
  const ui = useUi();
  return (
    <button
      type="button"
      className="save press"
      aria-pressed={saved}
      aria-label={saved ? ui.unsave(job.title) : ui.save(job.title)}
      onClick={() => toggleSaved(job)}
    >
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill={saved ? '#066BB8' : 'none'} stroke="#066BB8" strokeWidth="2">
        <path d="M6 3h12v18l-6-4-6 4z" />
      </svg>
    </button>
  );
}

/** Full-width button on the job page. */
export function SaveWide({ job }: { job: SavedJob }) {
  const saved = useSaved(job.id);
  const ui = useUi();
  return (
    <button type="button" className="btn press" aria-pressed={saved} onClick={() => toggleSaved(job)}>
      {saved ? ui.saved : ui.saveJob}
    </button>
  );
}
