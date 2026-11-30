-- HC-37 / ADR 0016: audit log of ticks made from the wall ("Mijn week"). Additive only. link_id is wall_tokens.id, never the token.
-- Rows older than 180 days are pruned by the tick route itself. Apply to the live database only after Dan's explicit yes.
CREATE TABLE wall_ticks (
  id TEXT PRIMARY KEY,
  link_id TEXT NOT NULL,
  card_id TEXT NOT NULL,
  done INTEGER NOT NULL CHECK (done IN (0,1)),
  at TEXT NOT NULL
);
CREATE INDEX wall_ticks_at ON wall_ticks (at);
