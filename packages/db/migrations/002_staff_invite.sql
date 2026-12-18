-- Staff accounts are set up from an emailed invite link (brief: admin with password plus authenticator code).
ALTER TABLE login_tokens MODIFY purpose ENUM('login','alert_confirm','employer_verify','staff_invite') NOT NULL;
