import type { CardVM } from '../lib/types';

/** Company logo, or its first letter on a colour that stays the same for that company. */
export function Mark({ job, size = 44 }: { job: Pick<CardVM, 'initial' | 'logoBg' | 'logoUrl' | 'company'>; size?: 40 | 44 | 48 | 60 }) {
  const cls = size === 44 ? 'mark' : `mark mark-${size}`;
  if (job.logoUrl) {
    return (
      <div className={cls} aria-hidden="true" style={{ background: '#fff', border: '1px solid #E1E7EF' }}>
        <img src={job.logoUrl} alt="" width={size} height={size} loading="lazy" decoding="async" referrerPolicy="no-referrer" />
      </div>
    );
  }
  return (
    <div className={cls} aria-hidden="true" style={{ background: job.logoBg }}>
      {job.initial}
    </div>
  );
}
