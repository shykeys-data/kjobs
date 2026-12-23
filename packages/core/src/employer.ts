import { slugify, type JobPost } from '@kjobs/shared';
import type { Database } from '@kjobs/db';
import { createLoginToken, consumeLoginToken, findOrCreateUser } from './auth.js';
import { emailLayout, escapeHtml, type Mailer } from './email.js';
import { htmlToText, sanitizeJobHtml } from './util/html.js';
import { dedupeHash, onJobLive } from './imports/pipeline.js';
import { SCAM_REJECT_FROM, scoreScam } from './imports/scam.js';
import { sha256 } from './util/crypto.js';

function textToHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (/^[-•*]\s/m.test(p) ? `<ul>${p.split('\n').map((l) => `<li>${escapeHtml(l.replace(/^[-•*]\s*/, ''))}</li>`).join('')}</ul>` : `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`))
    .join('');
}

/**
 * An employer posts a job. It waits until they confirm their email; then it goes
 * live straight away for a verified company, or to moderation otherwise.
 */
export async function submitEmployerJob(db: Database, mailer: Mailer, publicUrl: string, input: JobPost): Promise<{ jobId: number; status: 'check_email' | 'rejected' }> {
  const source = await db.selectFrom('sources').select(['id']).where('slug', '=', 'korrect-jobs').executeTakeFirstOrThrow();
  const html = sanitizeJobHtml(textToHtml(input.description));
  const text = htmlToText(html);
  const scam = scoreScam({
    title: input.title,
    text,
    companyName: input.companyName,
    companyWebsite: input.companyWebsite,
    applyUrl: input.applyUrl,
    applyEmail: input.applyEmail,
    salaryMonthlyUsd: input.salaryCurrency === 'USD' && (input.salaryMax ?? input.salaryMin) ? ((input.salaryMax ?? input.salaryMin)! * (input.salaryPeriod === 'YEAR' ? 1 / 12 : input.salaryPeriod === 'HOUR' ? 160 : 1)) : null,
    trusted: false,
  });

  const companySlug = slugify(input.companyName, 110);
  let company = await db.selectFrom('companies').select(['id', 'website']).where('slug', '=', companySlug).executeTakeFirst();
  if (!company) {
    const r = await db.insertInto('companies').values({ slug: companySlug, name: input.companyName, website: input.companyWebsite, ats_enabled: 0 }).executeTakeFirstOrThrow();
    company = { id: Number(r.insertId), website: input.companyWebsite };
  }
  const user = await findOrCreateUser(db, input.contactEmail, 'employer');
  await db.insertInto('company_members').values({ company_id: company.id, user_id: user.id }).ignore().execute();

  const eligibility = input.workplace === 'REMOTE' ? input.who : 'COUNTRIES';
  const ins = await db
    .insertInto('jobs')
    .values({
      source_id: source.id,
      company_id: company.id,
      external_id: `emp-${sha256(`${user.id}:${Date.now()}:${input.title}`).slice(0, 24)}`,
      dedupe_hash: dedupeHash(input.title, companySlug),
      title: input.title,
      description_html: html,
      description_text: text,
      apply_url: input.applyUrl ?? null,
      apply_email: input.applyEmail ?? null,
      source_url: null,
      workplace: input.workplace,
      eligibility,
      location_text: input.city || null,
      city: input.city || null,
      employment_type: input.employmentType,
      category_slug: input.category,
      salary_min: input.salaryMin ?? null,
      salary_max: input.salaryMax ?? null,
      salary_currency: input.salaryCurrency ?? null,
      salary_period: input.salaryPeriod ?? null,
      status: scam.score >= SCAM_REJECT_FROM ? 'rejected' : 'pending',
      scam_score: scam.score,
      posted_at: new Date(),
      valid_through: new Date(Date.now() + 30 * 86_400_000),
    })
    .executeTakeFirstOrThrow();
  const jobId = Number(ins.insertId);
  if (eligibility === 'COUNTRIES' && input.countries.length) {
    await db.insertInto('job_countries').values(input.countries.map((c) => ({ job_id: jobId, country_iso2: c }))).execute();
  }
  if (scam.reasons.length) await db.insertInto('job_scam_reasons').values(scam.reasons.map((r) => ({ job_id: jobId, code: r.code, detail: r.detail }))).execute();
  if (scam.score >= SCAM_REJECT_FROM) return { jobId, status: 'rejected' };

  const token = await createLoginToken(db, input.contactEmail, 'employer_verify', jobId);
  const link = `${publicUrl}/employers/verify?token=${token}`;
  await mailer.send({
    to: input.contactEmail,
    subject: `Confirm your job post: ${input.title}`,
    text: `Confirm your email to publish "${input.title}":\n${link}\n\nThe link works for 24 hours.`,
    html: emailLayout('Confirm your job post', `<p style="line-height:1.6">Confirm your email to publish <strong>${escapeHtml(input.title)}</strong>.</p><p><a href="${link}" style="display:inline-block;background:#066BB8;color:#FFFFFF;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:10px">Confirm and publish</a></p><p style="color:#475569">The link works for 24 hours.</p>`),
  });
  return { jobId, status: 'check_email' };
}

/** The host of a website address without "www.", or null when it isn't a web address. */
function hostOf(website: string | null | undefined): string | null {
  if (!website) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(website) ? website : `https://${website}`);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.hostname.toLowerCase().replace(/^www\./, '') : null;
  } catch {
    return null;
  }
}

/** True when the email's domain is the website's domain, or the website sits under it (jobs.acme.com and acme.com). */
export function emailMatchesWebsite(email: string, website: string | null | undefined): boolean {
  const host = hostOf(website);
  const domain = email.split('@')[1]?.toLowerCase().trim();
  if (!host || !domain || !domain.includes('.')) return false;
  return host === domain || host.endsWith(`.${domain}`) || domain.endsWith(`.${host}`);
}

/** Result of the email link: live for verified companies, otherwise waiting for a moderator. */
export async function verifyEmployerJob(db: Database, token: string): Promise<{ jobId: number; status: 'live' | 'in_review' } | null> {
  const t = await consumeLoginToken(db, token, 'employer_verify');
  if (!t?.refId) return null;
  const job = await db
    .selectFrom('jobs')
    .innerJoin('companies', 'companies.id', 'jobs.company_id')
    .select(['jobs.id', 'jobs.status', 'jobs.scam_score', 'companies.verified_at', 'companies.website'])
    .where('jobs.id', '=', t.refId)
    .executeTakeFirst();
  if (!job || job.status !== 'pending') return null;
  await db.updateTable('users').set({ email_verified_at: new Date() }).where('email', '=', t.email).execute();
  // Straight to live only when the company is verified and the poster's email is on the company's own
  // domain. Anyone else posting under a verified company's name goes to a moderator first.
  if (job.verified_at && job.scam_score < 30 && emailMatchesWebsite(t.email, job.website)) {
    await db.updateTable('jobs').set({ status: 'live', published_at: new Date() }).where('id', '=', job.id).execute();
    await onJobLive(db, job.id, { allow_social: 1 });
    return { jobId: job.id, status: 'live' };
  }
  return { jobId: job.id, status: 'in_review' };
}
