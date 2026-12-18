-- Company logos are saved on our own server, because many boards block other sites from loading them.
ALTER TABLE companies ADD COLUMN logo_file VARCHAR(80) NULL AFTER logo_url;
ALTER TABLE companies ADD COLUMN logo_checked_at DATETIME NULL AFTER logo_file;
