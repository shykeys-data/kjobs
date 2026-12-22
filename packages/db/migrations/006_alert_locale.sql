-- The language an alert's emails are written in: French for alerts created on /fr/ pages.
ALTER TABLE alerts ADD COLUMN locale ENUM('en','fr') NOT NULL DEFAULT 'en' AFTER frequency;
