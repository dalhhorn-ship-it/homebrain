-- HC-4: parent sessions. Only the SHA-256 of the session id is stored (ADR 0003 T6).
CREATE TABLE sessions (
  id_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  owner TEXT NOT NULL CHECK (owner IN ('Dan', 'Partner')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX sessions_expires_at ON sessions (expires_at);
