-- Some sources (Remotive) don't allow their jobs to be used for collecting or mailing email addresses.
ALTER TABLE sources ADD COLUMN allow_alerts TINYINT(1) NOT NULL DEFAULT 1 AFTER allow_social;
