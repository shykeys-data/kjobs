-- Korrect Jobs: core tables. MySQL 8.0.18+, InnoDB, utf8mb4.

CREATE TABLE countries (
  iso2 CHAR(2) NOT NULL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  slug VARCHAR(80) NOT NULL UNIQUE,
  demonym VARCHAR(80) NOT NULL,
  is_african TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1
);

CREATE TABLE categories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(60) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  parent_id INT UNSIGNED NULL,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE companies (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(120) NOT NULL UNIQUE,
  name VARCHAR(160) NOT NULL,
  website VARCHAR(255) NULL,
  logo_url VARCHAR(500) NULL,
  description TEXT NULL,
  ats_type ENUM('greenhouse','lever','ashby','workable','smartrecruiters','none') NOT NULL DEFAULT 'none',
  ats_token VARCHAR(120) NULL,
  ats_enabled TINYINT(1) NOT NULL DEFAULT 0,
  verified_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_companies_ats (ats_type, ats_token)
);

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  role ENUM('seeker','employer','moderator','admin') NOT NULL DEFAULT 'seeker',
  password_hash VARCHAR(255) NULL,
  totp_secret_enc VARCHAR(255) NULL,
  email_verified_at DATETIME NULL,
  failed_logins INT NOT NULL DEFAULT 0,
  locked_until DATETIME NULL,
  last_login_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE company_members (
  company_id BIGINT UNSIGNED NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  role ENUM('owner','member') NOT NULL DEFAULT 'owner',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (company_id, user_id),
  KEY ix_company_members_user (user_id),
  CONSTRAINT fk_cm_company FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE,
  CONSTRAINT fk_cm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE sessions (
  id_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at DATETIME NOT NULL,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  user_agent VARCHAR(255) NULL,
  KEY ix_sessions_user (user_id),
  KEY ix_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE login_tokens (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  purpose ENUM('login','alert_confirm','employer_verify') NOT NULL,
  ref_id BIGINT UNSIGNED NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_login_tokens_email (email)
);

CREATE TABLE sources (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(60) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  tier CHAR(1) NOT NULL,
  type ENUM('board_api','ats','employer','partner') NOT NULL,
  home_url VARCHAR(255) NULL,
  terms_url VARCHAR(255) NULL,
  terms_checked_at DATE NULL,
  allow_google_jobs TINYINT(1) NOT NULL DEFAULT 0,
  allow_sitemap TINYINT(1) NOT NULL DEFAULT 1,
  allow_social TINYINT(1) NOT NULL DEFAULT 1,
  show_logo TINYINT(1) NOT NULL DEFAULT 1,
  credit_text VARCHAR(160) NULL,
  schedule_minutes INT NOT NULL DEFAULT 360,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  last_run_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE import_runs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  source_id INT UNSIGNED NOT NULL,
  company_id BIGINT UNSIGNED NULL,
  status ENUM('running','ok','failed') NOT NULL DEFAULT 'running',
  fetched INT NOT NULL DEFAULT 0,
  created INT NOT NULL DEFAULT 0,
  updated INT NOT NULL DEFAULT 0,
  queued INT NOT NULL DEFAULT 0,
  rejected INT NOT NULL DEFAULT 0,
  closed INT NOT NULL DEFAULT 0,
  error TEXT NULL,
  started_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  KEY ix_import_runs_source (source_id, started_at),
  CONSTRAINT fk_runs_source FOREIGN KEY (source_id) REFERENCES sources(id)
);

CREATE TABLE jobs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  source_id INT UNSIGNED NOT NULL,
  company_id BIGINT UNSIGNED NOT NULL,
  external_id VARCHAR(191) NOT NULL,
  dedupe_hash CHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  description_html MEDIUMTEXT NOT NULL,
  description_text MEDIUMTEXT NOT NULL,
  apply_url VARCHAR(1000) NULL,
  apply_email VARCHAR(254) NULL,
  source_url VARCHAR(1000) NULL,
  workplace ENUM('REMOTE','HYBRID','ONSITE') NOT NULL DEFAULT 'REMOTE',
  eligibility ENUM('COUNTRIES','AFRICA','EMEA','WORLDWIDE','NOT_AFRICA','UNCLEAR') NOT NULL,
  location_text VARCHAR(300) NULL,
  city VARCHAR(80) NULL,
  employment_type ENUM('full_time','part_time','contract','internship') NULL,
  category_slug VARCHAR(60) NOT NULL DEFAULT 'other',
  salary_min INT UNSIGNED NULL,
  salary_max INT UNSIGNED NULL,
  salary_currency CHAR(3) NULL,
  salary_period ENUM('HOUR','MONTH','YEAR') NULL,
  status ENUM('pending','live','rejected','closed') NOT NULL DEFAULT 'pending',
  scam_score TINYINT UNSIGNED NOT NULL DEFAULT 0,
  posted_at DATETIME NOT NULL,
  valid_through DATETIME NULL,
  first_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_at DATETIME NULL,
  closed_at DATETIME NULL,
  apply_clicks INT UNSIGNED NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_jobs_source_external (source_id, external_id),
  KEY ix_jobs_dedupe (dedupe_hash),
  KEY ix_jobs_feed (status, workplace, posted_at, id),
  KEY ix_jobs_category (status, category_slug, posted_at, id),
  KEY ix_jobs_company (company_id, status),
  KEY ix_jobs_last_seen (source_id, status, last_seen_at),
  FULLTEXT KEY ft_jobs (title, description_text),
  CONSTRAINT fk_jobs_source FOREIGN KEY (source_id) REFERENCES sources(id),
  CONSTRAINT fk_jobs_company FOREIGN KEY (company_id) REFERENCES companies(id)
);

CREATE TABLE job_countries (
  job_id BIGINT UNSIGNED NOT NULL,
  country_iso2 CHAR(2) NOT NULL,
  PRIMARY KEY (job_id, country_iso2),
  KEY ix_job_countries_country (country_iso2, job_id),
  CONSTRAINT fk_jc_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE,
  CONSTRAINT fk_jc_country FOREIGN KEY (country_iso2) REFERENCES countries(iso2)
);

CREATE TABLE job_scam_reasons (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_id BIGINT UNSIGNED NOT NULL,
  code VARCHAR(40) NOT NULL,
  detail VARCHAR(300) NULL,
  KEY ix_scam_job (job_id),
  CONSTRAINT fk_scam_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE TABLE saved_jobs (
  user_id BIGINT UNSIGNED NOT NULL,
  job_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, job_id),
  CONSTRAINT fk_saved_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_saved_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE TABLE reports (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_id BIGINT UNSIGNED NOT NULL,
  reason ENUM('scam','fee_requested','closed','wrong_country','duplicate','other') NOT NULL,
  detail VARCHAR(1000) NULL,
  email VARCHAR(254) NULL,
  ip_hash CHAR(64) NULL,
  status ENUM('open','actioned','dismissed') NOT NULL DEFAULT 'open',
  handled_by BIGINT UNSIGNED NULL,
  handled_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_reports_status (status, created_at),
  KEY ix_reports_job (job_id),
  CONSTRAINT fk_reports_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE TABLE social_posts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  job_id BIGINT UNSIGNED NOT NULL,
  channel ENUM('telegram','linkedin','x') NOT NULL,
  status ENUM('queued','posted','failed','skipped') NOT NULL DEFAULT 'queued',
  external_id VARCHAR(120) NULL,
  cost_usd DECIMAL(8,4) NOT NULL DEFAULT 0,
  error VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  posted_at DATETIME NULL,
  UNIQUE KEY uq_social_job_channel (job_id, channel),
  KEY ix_social_status (channel, status, created_at),
  CONSTRAINT fk_social_job FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE
);

CREATE TABLE alerts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  country_iso2 CHAR(2) NOT NULL,
  q VARCHAR(100) NOT NULL DEFAULT '',
  category_slug VARCHAR(60) NULL,
  workplace ENUM('remote','onsite','any') NOT NULL DEFAULT 'remote',
  frequency ENUM('instant','daily','weekly') NOT NULL DEFAULT 'daily',
  token CHAR(32) NOT NULL UNIQUE,
  confirmed_at DATETIME NULL,
  unsubscribed_at DATETIME NULL,
  last_sent_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_alerts_due (frequency, confirmed_at, unsubscribed_at, last_sent_at),
  KEY ix_alerts_email (email),
  CONSTRAINT fk_alerts_country FOREIGN KEY (country_iso2) REFERENCES countries(iso2)
);

CREATE TABLE tasks (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  type VARCHAR(60) NOT NULL,
  payload JSON NOT NULL,
  status ENUM('queued','running','done','failed') NOT NULL DEFAULT 'queued',
  run_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  attempts INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  locked_at DATETIME NULL,
  locked_by VARCHAR(60) NULL,
  last_error VARCHAR(1000) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  finished_at DATETIME NULL,
  KEY ix_tasks_due (status, run_at, id)
);

CREATE TABLE audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NULL,
  action VARCHAR(60) NOT NULL,
  target_type VARCHAR(40) NULL,
  target_id VARCHAR(60) NULL,
  detail JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_audit_created (created_at),
  KEY ix_audit_user (user_id, created_at)
);

CREATE TABLE settings (
  `key` VARCHAR(80) NOT NULL PRIMARY KEY,
  value JSON NOT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
