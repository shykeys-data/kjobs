-- Admin access needs a session made by staff sign-in (password plus authenticator code), so an
-- emailed sign-in link can no longer open the back office. Staff sessions last 12 hours and
-- seeker sessions 30 days, so sessions that already exist keep their kind by their length.
ALTER TABLE sessions ADD COLUMN staff TINYINT(1) NOT NULL DEFAULT 0 AFTER user_id;
UPDATE sessions SET staff = 1 WHERE TIMESTAMPDIFF(HOUR, created_at, expires_at) <= 12;
-- The last authenticator step used to sign in, so a code works once.
ALTER TABLE users ADD COLUMN totp_last_step BIGINT NULL AFTER totp_secret_enc;
