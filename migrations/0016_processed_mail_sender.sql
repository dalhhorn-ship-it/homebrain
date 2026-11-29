-- HC-6/HC-8b: sender address (parsed, allowlisted) recorded per processed mail.
ALTER TABLE processed_mail ADD COLUMN sender TEXT;
