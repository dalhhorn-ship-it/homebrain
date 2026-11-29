-- HC-15: wall link tokens. Only the SHA-256 of the token is stored; one active link at a time (revoked_at IS NULL).
CREATE TABLE wall_tokens (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('family', 'loui')),
  created_at TEXT NOT NULL,
  revoked_at TEXT
);
