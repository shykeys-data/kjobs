-- Applied AI: one embedding per job for semantic matching, and the fraud model's score (shadow mode).
CREATE TABLE job_embeddings (
  job_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  model VARCHAR(100) NOT NULL,
  content_hash CHAR(64) NOT NULL,
  dims SMALLINT UNSIGNED NOT NULL,
  vec BLOB NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_job_embeddings_job FOREIGN KEY (job_id) REFERENCES jobs (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE jobs
  ADD COLUMN ml_scam_prob DECIMAL(4,3) NULL AFTER scam_score,
  ADD COLUMN ml_scored_at DATETIME NULL AFTER ml_scam_prob;

-- Trained models (the LSA term vectors), retrained daily by the worker.
CREATE TABLE ml_models (
  name VARCHAR(50) NOT NULL PRIMARY KEY,
  trained_at DATETIME NOT NULL,
  data LONGBLOB NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
