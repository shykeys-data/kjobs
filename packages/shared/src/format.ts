/** "3 hours ago", "2 days ago". Plain words, no abbreviations. */
export function timeAgo(date: Date | string, now: Date = new Date()): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const s = Math.max(0, Math.round((now.getTime() - d.getTime()) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} minute${m === 1 ? '' : 's'} ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} hour${h === 1 ? '' : 's'} ago`;
  const days = Math.round(h / 24);
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ago`;
  const months = Math.round(days / 30);
  return `${months} month${months === 1 ? '' : 's'} ago`;
}

const SYMBOL: Record<string, string> = { USD: '$', EUR: '€', GBP: '£', NGN: '₦', KES: 'KSh ', GHS: 'GH₵ ', ZAR: 'R ', EGP: 'E£ ' };
const PERIOD: Record<string, string> = { HOUR: 'hour', MONTH: 'month', YEAR: 'year' };

export function formatSalary(min: number | null, max: number | null, currency: string | null, period: string | null): string {
  if (!min && !max) return 'Salary not stated';
  const sym = (currency && SYMBOL[currency]) ?? (currency ? `${currency} ` : '');
  const n = (v: number) => v.toLocaleString('en-US');
  const range = min && max && min !== max ? `${sym}${n(min)}–${sym}${n(max)}` : `${sym}${n((min ?? max)!)}`;
  return period ? `${range} / ${PERIOD[period] ?? period.toLowerCase()}` : range;
}

export const EMPLOYMENT_LABEL: Record<string, string> = {
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
  internship: 'Internship',
};
