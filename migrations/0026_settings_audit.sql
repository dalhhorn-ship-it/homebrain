-- HC-38 (ADR 0017): change log of the Instellingen matrix ("Wat gaat waarheen"). Additive; the switches themselves live in calendar_settings.
CREATE TABLE settings_audit (
  id TEXT PRIMARY KEY,
  at TEXT NOT NULL,
  by TEXT NOT NULL,
  action TEXT NOT NULL, -- set | restore
  row TEXT,
  channel TEXT,
  old INTEGER,
  new INTEGER
);
