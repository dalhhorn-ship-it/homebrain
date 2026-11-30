-- HC-23: which date kinds become calendar invites, per calendar (family = Gezin, dan, partner). Seeded with the former fixed list
-- (study_day, holiday, birthday, event) so behaviour is unchanged until a parent ticks something.
CREATE TABLE calendar_settings (
  calendar TEXT NOT NULL,
  kind TEXT NOT NULL,
  enabled INTEGER NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (calendar, kind)
);
INSERT INTO calendar_settings (calendar, kind, enabled, updated_by, updated_at) VALUES
  ('family', 'test', 0, NULL, '2026-11-30T00:00:00Z'),
  ('family', 'study_day', 1, NULL, '2026-11-30T00:00:00Z'),
  ('family', 'holiday', 1, NULL, '2026-11-30T00:00:00Z'),
  ('family', 'birthday', 1, NULL, '2026-11-30T00:00:00Z'),
  ('family', 'event', 1, NULL, '2026-11-30T00:00:00Z'),
  ('family', 'deadline', 0, NULL, '2026-11-30T00:00:00Z'),
  ('family', 'other', 0, NULL, '2026-11-30T00:00:00Z'),
  ('dan', 'test', 0, NULL, '2026-11-30T00:00:00Z'),
  ('dan', 'study_day', 1, NULL, '2026-11-30T00:00:00Z'),
  ('dan', 'holiday', 1, NULL, '2026-11-30T00:00:00Z'),
  ('dan', 'birthday', 1, NULL, '2026-11-30T00:00:00Z'),
  ('dan', 'event', 1, NULL, '2026-11-30T00:00:00Z'),
  ('dan', 'deadline', 0, NULL, '2026-11-30T00:00:00Z'),
  ('dan', 'other', 0, NULL, '2026-11-30T00:00:00Z'),
  ('partner', 'test', 0, NULL, '2026-11-30T00:00:00Z'),
  ('partner', 'study_day', 1, NULL, '2026-11-30T00:00:00Z'),
  ('partner', 'holiday', 1, NULL, '2026-11-30T00:00:00Z'),
  ('partner', 'birthday', 1, NULL, '2026-11-30T00:00:00Z'),
  ('partner', 'event', 1, NULL, '2026-11-30T00:00:00Z'),
  ('partner', 'deadline', 0, NULL, '2026-11-30T00:00:00Z'),
  ('partner', 'other', 0, NULL, '2026-11-30T00:00:00Z');
