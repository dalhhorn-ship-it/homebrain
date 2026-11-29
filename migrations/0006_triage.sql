-- HC-6 triage: a processed mail is marked in the app store (not in Gmail), keyed by message id.
CREATE TABLE processed_mail (
  message_id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  outcome TEXT NOT NULL,
  processed_at TEXT NOT NULL
);
