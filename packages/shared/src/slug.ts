/** Lower-case, ASCII, hyphen-separated slug. Keeps it under `max` characters at a word break. */
export function slugify(input: string, max = 80): string {
  const s = input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const i = cut.lastIndexOf('-');
  return (i > 20 ? cut.slice(0, i) : cut).replace(/-+$/g, '');
}

/** Short public id from a number, e.g. 48213 -> "1a7x". Used at the end of job URLs. */
export function toPublicId(n: number): string {
  return n.toString(36);
}

export function fromPublicId(s: string): number | null {
  if (!/^[0-9a-z]{1,12}$/.test(s)) return null;
  const n = parseInt(s, 36);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** /job/customer-support-specialist-at-lumen-ledger-1a7x (brief section 10: /job/[title]-at-[company]-[id]) */
export function jobPath(title: string, company: string, id: number): string {
  const t = slugify(title, 60) || 'job';
  const c = slugify(company, 40) || 'company';
  return `/job/${t}-at-${c}-${toPublicId(id)}`;
}

/** Reads the id from the last segment of a job slug. */
export function idFromJobSlug(slug: string): number | null {
  const m = /-([0-9a-z]{1,12})$/.exec(slug);
  return m ? fromPublicId(m[1]!) : null;
}
