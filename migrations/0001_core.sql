-- HC-3 data foundation. Datetimes: UTC ISO strings; all-day dates: civil YYYY-MM-DD.
CREATE TABLE kids (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE
);
CREATE TABLE groups (
  name TEXT PRIMARY KEY,
  kid_id TEXT NOT NULL REFERENCES kids(id)
);
INSERT INTO kids (id, name) VALUES ('loui', 'Loui'), ('edial', 'Edial');
INSERT INTO groups (name, kid_id) VALUES ('Groep 6B', 'loui'), ('Groep 1/2B', 'edial');

CREATE TABLE dates (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  start TEXT NOT NULL,
  "end" TEXT,
  all_day INTEGER NOT NULL DEFAULT 0 CHECK (all_day IN (0, 1)),
  kind TEXT NOT NULL CHECK (kind IN ('study_day', 'holiday', 'birthday', 'event', 'deadline', 'test', 'other')),
  kid_id TEXT REFERENCES kids(id),
  visibility TEXT NOT NULL DEFAULT 'cockpit' CHECK (visibility IN ('cockpit', 'family', 'work')),
  dedup_key TEXT NOT NULL UNIQUE,
  confidence REAL,
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'confirmed', 'rejected')),
  attend INTEGER NOT NULL DEFAULT 0 CHECK (attend IN (0, 1)),
  created_at TEXT NOT NULL
);
CREATE INDEX dates_start ON dates (start);

CREATE TABLE cards (
  id TEXT PRIMARY KEY,
  system_key TEXT UNIQUE,
  title TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  due TEXT,
  owner TEXT NOT NULL DEFAULT 'Unassigned' CHECK (owner IN ('Dan', 'Partner', 'Unassigned')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  "column" TEXT NOT NULL DEFAULT 'todo',
  type TEXT NOT NULL DEFAULT 'taak' CHECK (type IN ('taak', 'oefenen', 'meenemen')),
  test_date_id TEXT REFERENCES dates(id),
  kid_id TEXT REFERENCES kids(id),
  created_at TEXT NOT NULL
);

CREATE TABLE source_links (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_type TEXT NOT NULL CHECK (item_type IN ('date', 'card', 'summary')),
  item_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('mail', 'import', 'plan')),
  ref TEXT NOT NULL,
  UNIQUE (item_type, item_id, kind, ref)
);

CREATE TABLE summaries (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  kid_id TEXT REFERENCES kids(id),
  group_name TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE summary_links (
  summary_id TEXT NOT NULL REFERENCES summaries(id),
  item_type TEXT NOT NULL CHECK (item_type IN ('date', 'card')),
  item_id TEXT NOT NULL,
  PRIMARY KEY (summary_id, item_type, item_id)
);

CREATE TABLE review_items (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL CHECK (target_type IN ('date', 'card', 'summary')),
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  confidence REAL,
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'approved', 'edited', 'rejected')),
  created_at TEXT NOT NULL
);

CREATE TABLE run_reports (
  id TEXT PRIMARY KEY,
  automation TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL DEFAULT 'running',
  counts TEXT NOT NULL DEFAULT '{}',
  errors TEXT NOT NULL DEFAULT '[]',
  tokens_in INTEGER NOT NULL DEFAULT 0,
  tokens_out INTEGER NOT NULL DEFAULT 0
);
