-- HC-35 slice 1 / ADR 0015: School hours as fixed Schema entries for Loui and Edial (PRD: 08:30-14:30 Mon, Tue, Thu, Fri; 08:30-12:00 Wed;
-- not in school holidays). Kids are looked up by name as in 0019 (live ids may differ). Idempotent: deterministic ids plus INSERT OR IGNORE,
-- and no insert for a kid/weekday that already has a School entry (e.g. one typed in the app), so a re-run or a manual entry is harmless.
-- Data migration: apply to the live database only after Dan's explicit yes.
WITH w(d, e) AS (VALUES (1, '14:30'), (2, '14:30'), (3, '12:00'), (4, '14:30'), (5, '14:30'))
INSERT OR IGNORE INTO schedule_entries (id, kid_id, title, place, weekday, start_time, end_time, day_part, valid_from, valid_until, skip_school_holidays, exceptions, created_at, updated_at)
  SELECT 'seed-school-' || k.id || '-' || w.d, k.id, 'School', NULL, w.d, '08:30', w.e, NULL, '2026-11-30', NULL, 1, '[]', '2026-11-30T00:00:00Z', '2026-11-30T00:00:00Z'
  FROM kids k, w
  WHERE k.name IN ('Loui', 'Edial')
    AND NOT EXISTS (SELECT 1 FROM schedule_entries s WHERE s.kid_id = k.id AND s.weekday = w.d AND lower(s.title) = 'school');
