-- HC-10 + Plan: free-text drafts for the next triage run, and projects (named groups of cards).
CREATE TABLE plan_drafts (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'processed', 'discarded')),
  created_at TEXT NOT NULL,
  processed_at TEXT
);
CREATE TABLE projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  created_at TEXT NOT NULL
);
CREATE TABLE project_cards (
  project_id TEXT NOT NULL REFERENCES projects(id),
  card_id TEXT NOT NULL REFERENCES cards(id),
  PRIMARY KEY (project_id, card_id)
);
