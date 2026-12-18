import { useEffect, useRef, useState } from 'react';
import type { CardVM } from '../lib/types';

/**
 * Company logo. When there is no logo, or the logo fails to load, the company's first letter
 * shows in white on a colour that stays the same for that company.
 */
export function Mark({ job, size = 44 }: { job: Pick<CardVM, 'initial' | 'logoBg' | 'logoUrl' | 'company'>; size?: 40 | 44 | 48 | 60 }) {
  const cls = size === 44 ? 'mark' : `mark mark-${size}`;
  const [failed, setFailed] = useState(false);
  const img = useRef<HTMLImageElement>(null);

  // A logo can fail before the page's script starts, when onError is not yet attached: check once on mount.
  useEffect(() => {
    const el = img.current;
    if (el && el.complete && el.naturalWidth === 0) setFailed(true);
  }, []);

  if (!job.logoUrl || failed) {
    return (
      <div className={cls} aria-hidden="true" style={{ background: job.logoBg }}>
        {job.initial}
      </div>
    );
  }
  return (
    <div className={`${cls} mark-logo`} aria-hidden="true" style={{ background: job.logoBg }} data-initial={job.initial}>
      <img ref={img} src={job.logoUrl} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
    </div>
  );
}
