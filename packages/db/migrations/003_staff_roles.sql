-- Staff roles for the back office: owner, admin, moderator, editor, viewer.
-- The first admin (set up from the server) becomes the owner.
ALTER TABLE users MODIFY role ENUM('seeker','employer','viewer','editor','moderator','admin','owner') NOT NULL DEFAULT 'seeker';
UPDATE users SET role = 'owner' WHERE role = 'admin';
ALTER TABLE users ADD COLUMN name VARCHAR(80) NULL AFTER email;
ALTER TABLE users ADD COLUMN invited_by BIGINT UNSIGNED NULL;
ALTER TABLE users ADD COLUMN disabled_at DATETIME NULL;
-- An invite remembers the role it grants and who sent it.
ALTER TABLE login_tokens ADD COLUMN meta VARCHAR(40) NULL AFTER ref_id;
