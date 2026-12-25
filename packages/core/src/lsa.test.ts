import { describe, expect, it } from 'vitest';
import { lsaVector, packLsa, tokenize, trainLsa, unpackLsa } from './ai/lsa.js';
import { dot } from './ai/vector.js';

const FIELDS: Record<string, { titles: string[]; words: string[] }> = {
  frontend: { titles: ['Frontend Developer', 'React Engineer', 'UI Engineer', 'Vue Developer'], words: ['react', 'javascript', 'typescript', 'css', 'html', 'components', 'browser', 'frontend', 'ui', 'vue', 'accessibility', 'design system'] },
  backend: { titles: ['Backend Engineer', 'API Developer', 'Python Developer', 'Node.js Engineer'], words: ['api', 'node.js', 'python', 'database', 'sql', 'postgres', 'server', 'backend', 'microservices', 'queues', 'scaling'] },
  finance: { titles: ['Accountant', 'Finance Officer', 'Bookkeeper', 'Tax Analyst'], words: ['accounting', 'ledger', 'bookkeeping', 'reconciliation', 'invoices', 'tax', 'audit', 'finance', 'ifrs', 'payroll'] },
  nursing: { titles: ['Registered Nurse', 'Clinic Nurse', 'Care Assistant'], words: ['nurse', 'patient', 'clinic', 'ward', 'care', 'medication', 'hospital', 'shifts', 'nursing'] },
  sales: { titles: ['Sales Executive', 'Account Manager', 'Business Developer'], words: ['sales', 'leads', 'crm', 'pipeline', 'quota', 'customers', 'revenue', 'negotiation', 'prospects'] },
};

function corpus(perField = 24): { field: string; text: string }[] {
  let seed = 7;
  const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const out: { field: string; text: string }[] = [];
  for (const [field, f] of Object.entries(FIELDS)) {
    for (let i = 0; i < perField; i++) {
      const title = f.titles[i % f.titles.length]!;
      const body = [...Array(14)].map(() => f.words[Math.floor(r() * f.words.length)]).join(' ');
      out.push({ field, text: `${title} ${title} ${title} We are hiring remotely across Africa. ${body}. Benefits include health cover and learning budget.` });
    }
  }
  return out;
}

describe('LSA', () => {
  it('tokenizes tech names, accents and stop words', () => {
    expect(tokenize('Développeur C++ / C# / .NET and Node.js — the best')).toEqual(['developpeur', 'cplusplus', 'csharp', 'dotnet', 'nodejs', 'best']);
  });

  it('needs enough posts to learn', () => {
    expect(trainLsa(['one react job', 'two'])).toBeNull();
  });

  it('puts posts with related words close together, without shared words', () => {
    const docs = corpus();
    const m = trainLsa(docs.map((d) => d.text), { dims: 16, now: new Date('2026-12-25T06:00:00Z') })!;
    expect(m).not.toBeNull();
    const react = lsaVector(m, 'React components in typescript');
    const frontend = lsaVector(m, 'Frontend UI with css and html');
    const accountant = lsaVector(m, 'Ledger reconciliation and invoices');
    expect(dot(react, frontend)).toBeGreaterThan(0.6);
    expect(dot(react, accountant)).toBeLessThan(0.2);
    // Unknown words give a zero vector, never NaN.
    expect(Array.from(lsaVector(m, 'zzzz qqqq')).every((x) => x === 0)).toBe(true);
    // Stored and loaded, the model gives the same vectors.
    const back = unpackLsa(packLsa(m));
    expect(dot(lsaVector(back, 'React components in typescript'), react)).toBeCloseTo(1, 5);
    expect(back.trainedAt).toBe('2026-12-25T06:00:00.000Z');
  });

  it('trains on a large corpus quickly', () => {
    const docs = corpus(1200).map((d) => d.text);
    const t = Date.now();
    const m = trainLsa(docs)!;
    expect(m.dims).toBeGreaterThan(8);
    expect(Date.now() - t).toBeLessThan(20_000);
  });
});
