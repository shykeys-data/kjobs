import type { BadgeVM } from '../lib/types';

export function Badge({ badge }: { badge: BadgeVM }) {
  return (
    <span className="badge" style={{ background: badge.bg, color: badge.fg }}>
      {badge.label}
    </span>
  );
}

export function VerifiedTag() {
  return (
    <span className="verified">
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M5 12l5 5 9-10" />
      </svg>
      Verified employer
    </span>
  );
}
