import type { Workplace } from '@kjobs/shared';
import type { EmploymentType, SalaryPeriod } from '@kjobs/db';

/** One job as an adapter reads it from a source, before any of our rules run. */
export interface RawJob {
  externalId: string;
  title: string;
  companyName: string;
  companyWebsite?: string | null;
  companyLogo?: string | null;
  descriptionHtml: string;
  applyUrl: string | null;
  /** The job's page on the source. Shown as the "via" link. */
  sourceUrl: string | null;
  /** Free text such as "Remote - Nigeria, Kenya" or "Home based - EMEA". */
  locationText: string;
  /** ISO2 codes when the source gives structured countries. */
  countries?: string[];
  /** The source, when its own labels need proof in the advert (see UNPROVEN_WORLDWIDE_SOURCES). */
  source?: string;
  /** True when the source says there is no location restriction. */
  worldwide?: boolean;
  workplace?: Workplace;
  employmentType?: EmploymentType | null;
  salary?: { min: number | null; max: number | null; currency: string | null; period: SalaryPeriod | null } | null;
  postedAt: Date;
  validThrough?: Date | null;
}

export interface FetchContext {
  userAgent: string;
  fetch: typeof fetch;
  /** ATS adapters read one company's board. */
  atsToken?: string;
  log: (msg: string) => void;
}

export interface Adapter {
  slug: string;
  fetchJobs(ctx: FetchContext): Promise<RawJob[]>;
}
