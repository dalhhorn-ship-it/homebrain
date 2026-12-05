-- HC-59: Date kind 'dws' ("Day a Week School"). The 19 Loui dates of 2027 are loaded by the registered job dws-import (src/features/dws), not here. A CHECK cannot be altered, so the table is rebuilt
-- (SQLite 12-step; D1 needs defer_foreign_keys because cards.test_date_id references dates). Same columns, data and index; additive for old code.
-- Apply to the live database BEFORE the code that writes kind 'dws' is deployed.
PRAGMA defer_foreign_keys = on;
CREATE TABLE dates_new (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  start TEXT NOT NULL,
  "end" TEXT,
  all_day INTEGER NOT NULL DEFAULT 0 CHECK (all_day IN (0, 1)),
  kind TEXT NOT NULL CHECK (kind IN ('study_day', 'holiday', 'birthday', 'event', 'deadline', 'test', 'other', 'dws')),
  kid_id TEXT REFERENCES kids(id),
  visibility TEXT NOT NULL DEFAULT 'cockpit' CHECK (visibility IN ('cockpit', 'family', 'work')),
  dedup_key TEXT NOT NULL UNIQUE,
  confidence REAL,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'confirmed', 'rejected')),
  attend INTEGER NOT NULL DEFAULT 0 CHECK (attend IN (0, 1)),
  created_at TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  approved_at TEXT
);
INSERT INTO dates_new (id, title, start, "end", all_day, kind, kid_id, visibility, dedup_key, confidence, status, attend, created_at, notes, approved_at)
  SELECT id, title, start, "end", all_day, kind, kid_id, visibility, dedup_key, confidence, status, attend, created_at, notes, approved_at FROM dates;
DROP TABLE dates;
ALTER TABLE dates_new RENAME TO dates;
CREATE INDEX dates_start ON dates (start);
