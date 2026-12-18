// Fresh database for the browser tests: migrations, reference data, sample jobs and one owner.
// Run with E2E_DATABASE_URL set. Writes e2e/.state.json with the owner's authenticator secret.
import { writeFileSync } from 'node:fs';
import { createDb, runMigrations, seedReferenceData, sql } from '@kjobs/db';
import { setStaffAccount } from '@kjobs/core';

const url = process.env.E2E_DATABASE_URL;
if (!url) throw new Error('E2E_DATABASE_URL is not set');
const db = createDb({ url });
const tables = await sql`SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE()`.execute(db);
await sql`SET FOREIGN_KEY_CHECKS = 0`.execute(db);
for (const r of tables.rows) await sql`DROP TABLE ${sql.id(r.t ?? r.TABLE_NAME)}`.execute(db);
await sql`SET FOREIGN_KEY_CHECKS = 1`.execute(db);
await runMigrations(db);
await seedReferenceData(db);

const source = await db.selectFrom('sources').select('id').where('slug', '=', 'greenhouse').executeTakeFirstOrThrow();
const now = Date.now();
const jobs = [
  { company: 'Moniepoint', title: 'Customer Support Specialist', cat: 'customer-support', elig: 'COUNTRIES', countries: ['NG', 'GH'], place: 'REMOTE' },
  { company: 'Canonical', title: 'Senior Backend Engineer', cat: 'software-engineering', elig: 'WORLDWIDE', countries: [], place: 'REMOTE' },
  { company: 'Kuda', title: 'Product Designer', cat: 'design', elig: 'AFRICA', countries: [], place: 'REMOTE' },
  { company: 'Paystack', title: 'Data Analyst', cat: 'data', elig: 'EMEA', countries: [], place: 'REMOTE' },
  { company: 'Flutterwave', title: 'Operations Lead', cat: 'operations', elig: 'COUNTRIES', countries: ['NG'], place: 'ONSITE', city: 'Lagos' },
  { company: 'Andela', title: 'Support Team Lead', cat: 'customer-support', elig: 'COUNTRIES', countries: ['NG'], place: 'REMOTE', status: 'pending' },
];
let i = 0;
for (const j of jobs) {
  i++;
  const slug = j.company.toLowerCase();
  await db.insertInto('companies').values({ slug, name: j.company, ats_enabled: 0 }).ignore().execute();
  const c = await db.selectFrom('companies').select('id').where('slug', '=', slug).executeTakeFirstOrThrow();
  const posted = new Date(now - i * 3_600_000);
  const r = await db
    .insertInto('jobs')
    .values({
      source_id: source.id,
      company_id: c.id,
      external_id: `e2e-${i}`,
      dedupe_hash: `e2e-${i}`.padEnd(64, '0'),
      title: j.title,
      description_html: `<p>${j.title} at ${j.company}. You will work with a friendly team on real customer problems. We hire across Africa.</p>`,
      description_text: `${j.title} at ${j.company}. You will work with a friendly team on real customer problems. We hire across Africa.`,
      apply_url: `https://jobs.example.com/${slug}/${i}`,
      source_url: `https://jobs.example.com/${slug}/${i}`,
      workplace: j.place,
      eligibility: j.elig,
      location_text: j.city ? `${j.city}, Nigeria` : 'Remote',
      city: j.city ?? null,
      employment_type: 'full_time',
      category_slug: j.cat,
      salary_min: 1200,
      salary_max: 1600,
      salary_currency: 'USD',
      salary_period: 'MONTH',
      status: j.status ?? 'live',
      posted_at: posted,
      published_at: j.status === 'pending' ? null : posted,
    })
    .executeTakeFirst();
  const id = Number(r.insertId);
  for (const iso of j.countries) await db.insertInto('job_countries').values({ job_id: id, country_iso2: iso }).execute();
}
const { totpSecret } = await setStaffAccount(db, process.env.APP_SECRET ?? 'e2e-secret-e2e-secret-e2e-secret-e2e-secret', 'owner@e2e.test', 'e2e-owner-long-password', 'owner');
writeFileSync(new URL('./.state.json', import.meta.url), JSON.stringify({ email: 'owner@e2e.test', password: 'e2e-owner-long-password', totpSecret }));
await db.destroy();
console.log('e2e database ready');
