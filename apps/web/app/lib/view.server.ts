import type { JobCard } from '@kjobs/core';
import { EMPLOYMENT_LABEL, countryByIso, timeAgo } from '@kjobs/shared';
import type { CardVM } from './types';

const LOGO_COLOURS = ['#0F766E', '#1E40AF', '#7C2D12', '#6D28D9', '#15803D', '#B45309', '#0E7490', '#9D174D'];

/** Same company, same colour, on every page. */
export function logoColour(name: string): string {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return LOGO_COLOURS[h % LOGO_COLOURS.length]!;
}

/** First letter as a whole grapheme, so names that start with an accent or emoji still work. */
export function initialOf(name: string): string {
  const seg = new Intl.Segmenter('en', { granularity: 'grapheme' });
  for (const { segment } of seg.segment(name.trim())) {
    if (/\p{L}|\p{N}/u.test(segment)) return segment.toUpperCase();
  }
  return '?';
}

/** Remote OK allows its name but never its logo (brief, source rules). */
function logoAllowed(card: JobCard): boolean {
  return Boolean(card.company.logoUrl) && card.source.slug !== 'remoteok';
}

export function placeOf(card: JobCard): string {
  if (card.workplace === 'REMOTE') return 'Remote';
  const where = card.locationText || (card.countries[0] ? countryByIso(card.countries[0])?.name : null) || '';
  return [where, card.workplace === 'HYBRID' ? 'Hybrid' : 'On-site'].filter(Boolean).join(' · ');
}

/**
 * Where a job came from, in words a job seeker knows (brief: careers-feed jobs show the company's
 * careers page; board jobs credit the board). Greenhouse, Ashby and the like are tools nobody searches for.
 */
export function sourceLabel(card: Pick<JobCard, 'source' | 'company'>): string {
  if (card.source.slug === 'korrect-jobs') return 'Korrect Jobs (employer)';
  if (card.source.tier === 'B') return `${card.company.name} careers page`;
  return card.source.credit ?? card.source.name;
}

/** The small line under the Apply button: "via Himalayas", "via their careers page", or nothing. */
/** Credit lines some sources ask for on every job page that shows their listing. */
const POWERED_BY: Record<string, { text: string; href: string }> = {
  remotejobsorg: { text: 'Powered by RemoteJobs.org', href: 'https://remotejobs.org' },
};

export function poweredBy(card: Pick<JobCard, 'source'>): { text: string; href: string } | null {
  return POWERED_BY[card.source.slug] ?? null;
}

export function applyVia(card: Pick<JobCard, 'source'>): string | null {
  if (card.source.slug === 'korrect-jobs') return null;
  if (card.source.tier === 'B') return 'via their careers page';
  return `via ${card.source.credit ?? card.source.name}`;
}

export function toCard(card: JobCard, now = new Date()): CardVM {
  return {
    id: card.id,
    path: card.path,
    title: card.title,
    company: card.company.name,
    companyPath: card.company.slug ? `/company/${card.company.slug}` : null,
    verified: card.company.verified,
    initial: initialOf(card.company.name),
    logoBg: logoColour(card.company.name),
    logoUrl: logoAllowed(card) ? card.company.logoUrl : null,
    badge: { label: card.badge.label, bg: card.badge.bg, fg: card.badge.fg },
    type: (card.employmentType && EMPLOYMENT_LABEL[card.employmentType]) || 'Full-time',
    place: placeOf(card),
    salary: card.salaryText,
    source: sourceLabel(card),
    posted: timeAgo(card.postedAt, now),
    postedIso: card.postedAt,
    addedIso: card.addedAt,
  };
}
