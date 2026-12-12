import * as heNs from 'he';
import sanitizeNs from 'sanitize-html';

// Both are CommonJS; Node and the test runner expose the export differently.
const he = ((heNs as unknown as { default?: typeof heNs }).default ?? heNs) as typeof heNs;
const sanitize = ((sanitizeNs as unknown as { default?: typeof sanitizeNs }).default ?? sanitizeNs) as typeof sanitizeNs;

/** Windows-1252 characters in 0x80-0x9F, mapped back to their byte values. */
const CP1252: Record<string, number> = {
  '\u20ac': 0x80, '\u201a': 0x82, '\u0192': 0x83, '\u201e': 0x84, '\u2026': 0x85, '\u2020': 0x86, '\u2021': 0x87, '\u02c6': 0x88,
  '\u2030': 0x89, '\u0160': 0x8a, '\u2039': 0x8b, '\u0152': 0x8c, '\u017d': 0x8e, '\u2018': 0x91, '\u2019': 0x92, '\u201c': 0x93,
  '\u201d': 0x94, '\u2022': 0x95, '\u2013': 0x96, '\u2014': 0x97, '\u02dc': 0x98, '\u2122': 0x99, '\u0161': 0x9a, '\u203a': 0x9b,
  '\u0153': 0x9c, '\u017e': 0x9e, '\u0178': 0x9f,
};

/** Fixes text that was UTF-8 but read as Windows-1252 upstream ("Youâ€™ll" -> "You’ll"). */
export function fixMojibake(s: string): string {
  if (!/[\u00c2-\u00f4][\u0080-\u00bf\u20ac\u201a-\u203a\u2122\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192\u02c6\u02dc]/.test(s)) return s;
  const bytes: number[] = [];
  for (const ch of s) {
    const code = ch.codePointAt(0)!;
    if (code < 0x100) bytes.push(code);
    else if (CP1252[ch] !== undefined) bytes.push(CP1252[ch]!);
    else return s; // a real non-Latin character: the text was fine
  }
  const fixed = Buffer.from(bytes).toString('utf8');
  return fixed.includes('\uFFFD') ? s : fixed;
}

/** The tags a job description may keep. No images, scripts, styles, iframes or forms. */
export function sanitizeJobHtml(html: string): string {
  return sanitize(fixMojibake(html), {
    allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li', 'h2', 'h3', 'h4', 'blockquote', 'a', 'hr', 'code', 'pre'],
    allowedAttributes: { a: ['href', 'rel', 'target'] },
    allowedSchemes: ['https', 'http', 'mailto'],
    transformTags: {
      h1: 'h2',
      h5: 'h4',
      h6: 'h4',
      div: 'p',
      a: (tagName, attribs) => ({ tagName, attribs: { href: attribs.href ?? '', rel: 'nofollow noopener ugc', target: '_blank' } }),
    },
    allowedAttributesByTag: undefined,
    exclusiveFilter: (frame) => ['p', 'li', 'strong', 'b', 'em', 'h2', 'h3', 'h4'].includes(frame.tag) && !frame.text.trim() && !frame.mediaChildren?.length,
  } as sanitizeNs.IOptions).replace(/(<br\s*\/?>\s*){3,}/g, '<br><br>');
}

/** Plain text for search and the scam check. */
export function htmlToText(html: string): string {
  return he
    .decode(
      html
        .replace(/<(br|\/p|\/li|\/h[1-6]|\/div)\s*\/?>/gi, '\n')
        .replace(/<li[^>]*>/gi, '• ')
        .replace(/<[^>]+>/g, ' '),
    )
    .replace(/[ \t ]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
}

/** Greenhouse sends descriptions HTML-escaped once ("&lt;p&gt;"). */
export function decodeEntities(s: string): string {
  return he.decode(s);
}

export function excerpt(text: string, max = 160): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 20))}…`;
}
