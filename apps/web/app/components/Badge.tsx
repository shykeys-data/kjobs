import type { BadgeVM } from '../lib/types';
import { useUi } from '../lib/i18n';

export function Badge({ badge }: { badge: BadgeVM }) {
  return (
    <span className="badge" style={{ background: badge.bg, color: badge.fg }}>
      {badge.label}
    </span>
  );
}

export function VerifiedTag() {
  const ui = useUi();
  return (
    <span className="verified">
      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
        <path d="M5 12l5 5 9-10" />
      </svg>
      {ui.verifiedEmployer}
    </span>
  );
}
