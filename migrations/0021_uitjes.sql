-- HC-31: the weekend brief (Drive Key docs/uitjes.md) posted by the daily triage run. One row: the current brief plus the previous one for rollback.
-- Never read by calendars, tasks, invites or the digest.
CREATE TABLE uitjes_brief (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  text TEXT NOT NULL,
  hash TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  prev_text TEXT,
  prev_hash TEXT,
  prev_updated_at TEXT
);
