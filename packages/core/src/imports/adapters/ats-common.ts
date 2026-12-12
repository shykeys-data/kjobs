import type { Workplace } from '@kjobs/shared';

/** "Remote, Kenya" -> REMOTE; "Hybrid - Lagos" -> HYBRID; "Kaduna, Nigeria" -> ONSITE. */
export function workplaceFrom(text: string, hint?: string | boolean | null): Workplace {
  const h = typeof hint === 'boolean' ? (hint ? 'remote' : '') : (hint ?? '').toLowerCase();
  if (h.includes('hybrid')) return 'HYBRID';
  if (h.includes('remote')) return 'REMOTE';
  if (h.includes('onsite') || h.includes('on-site') || h.includes('in office')) return 'ONSITE';
  const t = text.toLowerCase();
  if (/hybrid/.test(t)) return 'HYBRID';
  if (/remote|home[ -]based|work from home|anywhere|worldwide|distributed/.test(t)) return 'REMOTE';
  return 'ONSITE';
}
