import type { ColumnType, Generated, Insertable, Selectable, Updateable } from 'kysely';
import type { Eligibility, Workplace } from '@kjobs/shared';

/** A column the database fills in on insert (default or auto-increment). */
type Defaulted<T> = ColumnType<T, T | undefined, T>;
type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>;
type Optional<T> = ColumnType<T | null, T | null | undefined, T | null>;
type NullableTimestamp = ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
type Bool = ColumnType<number, number | boolean | undefined, number | boolean>;
type Json<T> = ColumnType<T, string, string>;

export interface CountriesTable {
  iso2: string;
  name: string;
  slug: string;
  demonym: string;
  is_african: Bool;
  is_active: Bool;
}

export interface CategoriesTable {
  id: Generated<number>;
  slug: string;
  name: string;
  parent_id: number | null;
  sort_order: Defaulted<number>;
}

export type AtsType = 'greenhouse' | 'lever' | 'ashby' | 'workable' | 'teamtailor' | 'smartrecruiters' | 'recruitee' | 'none';

export interface CompaniesTable {
  id: Generated<number>;
  slug: string;
  name: string;
  website: string | null;
  logo_url: string | null;
  logo_file: Optional<string>;
  logo_checked_at: NullableTimestamp;
  description: string | null;
  ats_type: Defaulted<AtsType>;
  ats_token: string | null;
  ats_enabled: Bool;
  verified_at: NullableTimestamp;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export type Role = 'seeker' | 'employer' | StaffRole;
export type StaffRole = 'viewer' | 'editor' | 'moderator' | 'admin' | 'owner';

export interface UsersTable {
  id: Generated<number>;
  email: string;
  name: Optional<string>;
  role: Defaulted<Role>;
  password_hash: string | null;
  totp_secret_enc: string | null;
  totp_last_step: Optional<number>;
  email_verified_at: NullableTimestamp;
  failed_logins: Defaulted<number>;
  locked_until: NullableTimestamp;
  last_login_at: NullableTimestamp;
  invited_by: Optional<number>;
  disabled_at: NullableTimestamp;
  created_at: Timestamp;
}

export interface CompanyMembersTable {
  company_id: number;
  user_id: number;
  role: Defaulted<'owner' | 'member'>;
  created_at: Timestamp;
}

export interface SessionsTable {
  id_hash: string;
  user_id: number;
  /** 1 only for sessions made by staff sign-in (password plus authenticator code). */
  staff: Defaulted<number>;
  created_at: Timestamp;
  expires_at: Date | string;
  last_seen_at: Timestamp;
  user_agent: string | null;
}

export interface LoginTokensTable {
  token_hash: string;
  email: string;
  purpose: 'login' | 'alert_confirm' | 'employer_verify' | 'staff_invite';
  ref_id: number | null;
  meta: Optional<string>;
  expires_at: Date | string;
  used_at: NullableTimestamp;
  created_at: Timestamp;
}

export type SourceType = 'board_api' | 'ats' | 'employer' | 'partner';

export interface SourcesTable {
  id: Generated<number>;
  slug: string;
  name: string;
  tier: string;
  type: SourceType;
  home_url: string | null;
  terms_url: string | null;
  terms_checked_at: NullableTimestamp;
  allow_google_jobs: Bool;
  allow_sitemap: Bool;
  allow_social: Bool;
  allow_alerts: Defaulted<number>;
  show_logo: Bool;
  credit_text: string | null;
  schedule_minutes: Defaulted<number>;
  enabled: Bool;
  last_run_at: NullableTimestamp;
  created_at: Timestamp;
}

export interface ImportRunsTable {
  id: Generated<number>;
  source_id: number;
  company_id: number | null;
  status: Defaulted<'running' | 'ok' | 'failed'>;
  fetched: Defaulted<number>;
  created: Defaulted<number>;
  updated: Defaulted<number>;
  queued: Defaulted<number>;
  rejected: Defaulted<number>;
  closed: Defaulted<number>;
  error: string | null;
  started_at: Timestamp;
  finished_at: NullableTimestamp;
}

export type JobStatus = 'pending' | 'live' | 'rejected' | 'closed';
export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'internship';
export type SalaryPeriod = 'HOUR' | 'MONTH' | 'YEAR';

export interface JobsTable {
  id: Generated<number>;
  source_id: number;
  company_id: number;
  external_id: string;
  dedupe_hash: string;
  title: string;
  description_html: string;
  description_text: string;
  apply_url: string | null;
  apply_email: string | null;
  source_url: string | null;
  workplace: Defaulted<Workplace>;
  eligibility: Eligibility;
  location_text: string | null;
  city: string | null;
  employment_type: EmploymentType | null;
  category_slug: Defaulted<string>;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_period: SalaryPeriod | null;
  status: Defaulted<JobStatus>;
  scam_score: Defaulted<number>;
  /** Fraud model's scam probability (0 to 1), shadow mode: shown to moderators, never acts on its own. */
  ml_scam_prob: ColumnType<string | null, string | number | null | undefined, string | number | null>;
  ml_scored_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  /** Last automatic second check of a waiting job, and its outcome in plain words. */
  vetted_at: ColumnType<Date | null, Date | string | null | undefined, Date | string | null>;
  vet_note: string | null;
  posted_at: Date | string;
  valid_through: NullableTimestamp;
  first_seen_at: Timestamp;
  last_seen_at: Timestamp;
  published_at: NullableTimestamp;
  closed_at: NullableTimestamp;
  apply_clicks: Defaulted<number>;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export interface JobCountriesTable {
  job_id: number;
  country_iso2: string;
}

export interface JobScamReasonsTable {
  id: Generated<number>;
  job_id: number;
  code: string;
  detail: string | null;
}

export interface SavedJobsTable {
  user_id: number;
  job_id: number;
  created_at: Timestamp;
}

export type ReportReason = 'scam' | 'fee_requested' | 'closed' | 'wrong_country' | 'duplicate' | 'other';

export interface ReportsTable {
  id: Generated<number>;
  job_id: number;
  reason: ReportReason;
  detail: string | null;
  email: string | null;
  ip_hash: string | null;
  status: Defaulted<'open' | 'actioned' | 'dismissed'>;
  handled_by: number | null;
  handled_at: NullableTimestamp;
  created_at: Timestamp;
}

export type SocialChannel = 'telegram' | 'linkedin' | 'x';

export interface SocialPostsTable {
  id: Generated<number>;
  job_id: number;
  channel: SocialChannel;
  status: Defaulted<'queued' | 'posted' | 'failed' | 'skipped'>;
  external_id: string | null;
  cost_usd: Defaulted<string>;
  error: string | null;
  created_at: Timestamp;
  posted_at: NullableTimestamp;
}

export interface AlertsTable {
  id: Generated<number>;
  email: string;
  country_iso2: string;
  q: Defaulted<string>;
  category_slug: string | null;
  workplace: Defaulted<'remote' | 'onsite' | 'any'>;
  frequency: Defaulted<'instant' | 'daily' | 'weekly'>;
  /** Language of the alert's emails (migration 006). */
  locale: Defaulted<'en' | 'fr'>;
  token: string;
  confirmed_at: NullableTimestamp;
  unsubscribed_at: NullableTimestamp;
  last_sent_at: NullableTimestamp;
  created_at: Timestamp;
}

export interface TasksTable {
  id: Generated<number>;
  type: string;
  payload: Json<Record<string, unknown>>;
  status: Defaulted<'queued' | 'running' | 'done' | 'failed'>;
  run_at: Timestamp;
  attempts: Defaulted<number>;
  max_attempts: Defaulted<number>;
  locked_at: NullableTimestamp;
  locked_by: string | null;
  last_error: string | null;
  created_at: Timestamp;
  finished_at: NullableTimestamp;
}

export interface AuditLogTable {
  id: Generated<number>;
  user_id: number | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  detail: Json<Record<string, unknown>> | null;
  created_at: Timestamp;
}

export interface SettingsTable {
  key: string;
  value: Json<unknown>;
  updated_at: Timestamp;
}

export interface JobEmbeddingsTable {
  job_id: number;
  model: string;
  /** SHA-256 of the text that was embedded; a new hash means the job changed and gets a fresh vector. */
  content_hash: string;
  dims: number;
  /** Float32 values, little-endian, L2-normalised. */
  vec: Buffer;
  created_at: ColumnType<Date, Date | string | undefined, Date | string>;
}

export interface MlModelsTable {
  name: string;
  trained_at: ColumnType<Date, Date | string, Date | string>;
  data: Buffer;
}

export interface SchemaMigrationsTable {
  name: string;
  applied_at: Timestamp;
}

export interface DB {
  countries: CountriesTable;
  categories: CategoriesTable;
  companies: CompaniesTable;
  users: UsersTable;
  company_members: CompanyMembersTable;
  sessions: SessionsTable;
  login_tokens: LoginTokensTable;
  sources: SourcesTable;
  import_runs: ImportRunsTable;
  jobs: JobsTable;
  job_countries: JobCountriesTable;
  job_scam_reasons: JobScamReasonsTable;
  job_embeddings: JobEmbeddingsTable;
  ml_models: MlModelsTable;
  saved_jobs: SavedJobsTable;
  reports: ReportsTable;
  social_posts: SocialPostsTable;
  alerts: AlertsTable;
  tasks: TasksTable;
  audit_log: AuditLogTable;
  settings: SettingsTable;
  schema_migrations: SchemaMigrationsTable;
}

export type Job = Selectable<JobsTable>;
export type NewJob = Insertable<JobsTable>;
export type JobUpdate = Updateable<JobsTable>;
export type Company = Selectable<CompaniesTable>;
export type Source = Selectable<SourcesTable>;
export type User = Selectable<UsersTable>;
export type Alert = Selectable<AlertsTable>;
