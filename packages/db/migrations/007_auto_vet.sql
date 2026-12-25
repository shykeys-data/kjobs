-- Automatic second check of waiting jobs: when it last looked, and what it decided or why it held the job.
ALTER TABLE jobs
  ADD COLUMN vetted_at DATETIME NULL AFTER ml_scored_at,
  ADD COLUMN vet_note VARCHAR(300) NULL AFTER vetted_at;
