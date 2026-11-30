-- HC-28 slice 1 / ADR 0014: fixed weekly appointments per kid ("Schema"). Occurrences are computed for display, never stored per day.
-- Either start_time+end_time or day_part, never both. exceptions = JSON array of {from, until}: "MM-DD" (every year, may wrap
-- the new year) or "YYYY-MM-DD" (one period), both ends in the same format.
CREATE TABLE schedule_entries (
  id TEXT PRIMARY KEY,
  kid_id TEXT NOT NULL REFERENCES kids(id),
  title TEXT NOT NULL,
  place TEXT,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  start_time TEXT,
  end_time TEXT,
  day_part TEXT CHECK (day_part IN ('ochtend', 'middag', 'hele dag')),
  valid_from TEXT NOT NULL,
  valid_until TEXT,
  skip_school_holidays INTEGER NOT NULL DEFAULT 0 CHECK (skip_school_holidays IN (0, 1)),
  exceptions TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK ((day_part IS NULL AND start_time IS NOT NULL AND end_time IS NOT NULL) OR (day_part IS NOT NULL AND start_time IS NULL AND end_time IS NULL)),
  CHECK (valid_until IS NULL OR valid_until >= valid_from)
);
CREATE INDEX schedule_entries_kid ON schedule_entries (kid_id, weekday);

-- Seeds look the kid up by name, because live kid ids may differ from 0001 (assumptions from the PRD, editable in the app). The migration runs once, so it is the single, idempotent-by-construction source.
INSERT INTO schedule_entries (id, kid_id, title, place, weekday, start_time, end_time, day_part, valid_from, valid_until, skip_school_holidays, exceptions, created_at, updated_at)
  SELECT 'seed-bso-hoenstraat', id, 'BSO Hoenstraat', NULL, 1, NULL, NULL, 'middag', '2026-11-30', NULL, 0, '[{"from":"12-24","until":"01-01"}]', '2026-11-30T00:00:00Z', '2026-11-30T00:00:00Z' FROM kids WHERE name = 'Loui';
INSERT INTO schedule_entries (id, kid_id, title, place, weekday, start_time, end_time, day_part, valid_from, valid_until, skip_school_holidays, exceptions, created_at, updated_at)
  SELECT 'seed-bso-compananny', id, 'BSO CompaNanny', NULL, 3, NULL, NULL, 'middag', '2026-11-30', NULL, 0, '[{"from":"12-24","until":"01-01"}]', '2026-11-30T00:00:00Z', '2026-11-30T00:00:00Z' FROM kids WHERE name = 'Loui';
INSERT INTO schedule_entries (id, kid_id, title, place, weekday, start_time, end_time, day_part, valid_from, valid_until, skip_school_holidays, exceptions, created_at, updated_at)
  SELECT 'seed-karate', id, 'Karate', NULL, 6, '09:45', '10:45', NULL, '2026-11-30', NULL, 0, '[]', '2026-11-30T00:00:00Z', '2026-11-30T00:00:00Z' FROM kids WHERE name = 'Loui';
INSERT INTO schedule_entries (id, kid_id, title, place, weekday, start_time, end_time, day_part, valid_from, valid_until, skip_school_holidays, exceptions, created_at, updated_at)
  SELECT 'seed-judo', id, 'Judo', NULL, 6, '09:45', '10:45', NULL, '2026-11-30', '2027-02-27', 0, '[]', '2026-11-30T00:00:00Z', '2026-11-30T00:00:00Z' FROM kids WHERE name = 'Edial';
