import type { JobDetail } from '@kjobs/core';
import { AFRICAN_COUNTRIES, countryByIso } from '@kjobs/shared';

/** Days a job stays live without a closing date of its own. */
const JOB_MAX_DAYS = 30;

const TYPE: Record<string, string> = { full_time: 'FULL_TIME', part_time: 'PART_TIME', contract: 'CONTRACTOR', internship: 'INTERN' };

/**
 * JobPosting markup (Google job posting guidelines). Only for live Tier A and B jobs whose
 * source allows it; board jobs never get it (Himalayas forbids it). Every accepted country
 * goes in applicantLocationRequirements; a remote job with no country to list gets no markup.
 */
export function jobPostingLd(job: JobDetail, url: string): Record<string, unknown> | null {
  if (job.status !== 'live' || !job.allowGoogleJobs || !['A', 'B'].includes(job.source.tier)) return null;
  const ld: Record<string, unknown> = {
    '@type': 'JobPosting',
    title: job.title,
    description: job.descriptionHtml,
    datePosted: job.postedAt,
    url,
    hiringOrganization: {
      '@type': 'Organization',
      name: job.company.name,
      ...(job.companyWebsite ? { sameAs: job.companyWebsite } : {}),
      ...(job.company.logoUrl ? { logo: new URL(job.company.logoUrl, url).toString() } : {}),
    },
    identifier: { '@type': 'PropertyValue', name: 'Korrect Jobs', value: String(job.id) },
    directApply: false,
  };
  // Jobs with no closing date of their own close here 30 days after posting (the worker's
  // second check), so that is the date Google gets.
  ld.validThrough = job.validThrough ?? new Date(new Date(job.postedAt).getTime() + JOB_MAX_DAYS * 86_400_000).toISOString();
  if (job.employmentType && TYPE[job.employmentType]) ld.employmentType = TYPE[job.employmentType];
  if (job.workplace === 'REMOTE') {
    ld.jobLocationType = 'TELECOMMUTE';
    // Google rejects a remote JobPosting without applicantLocationRequirements. Worldwide jobs are
    // open to every African country, so they list all of them, like AFRICA and EMEA jobs.
    const iso =
      job.eligibility === 'COUNTRIES'
        ? job.countries
        : job.eligibility === 'AFRICA' || job.eligibility === 'EMEA' || job.eligibility === 'WORLDWIDE'
          ? AFRICAN_COUNTRIES.map((c) => c.iso2)
          : [];
    if (!iso.length) return null;
    ld.applicantLocationRequirements = iso.map((c) => ({ '@type': 'Country', name: countryByIso(c)?.name ?? c }));
  } else {
    const iso = job.countries[0];
    ld.jobLocation = {
      '@type': 'Place',
      address: {
        '@type': 'PostalAddress',
        ...(job.locationText ? { addressLocality: job.locationText.split(',')[0]!.trim() } : {}),
        ...(iso ? { addressCountry: iso } : {}),
      },
    };
  }
  const s = job.salary;
  if ((s.min || s.max) && s.currency && s.period) {
    ld.baseSalary = {
      '@type': 'MonetaryAmount',
      currency: s.currency,
      value: { '@type': 'QuantitativeValue', ...(s.min ? { minValue: s.min } : {}), ...(s.max ? { maxValue: s.max } : {}), unitText: s.period },
    };
  }
  return ld;
}
