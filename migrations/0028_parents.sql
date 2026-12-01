-- HC-46 (ADR 0019): the delivery-facing parents (mail recipients, invite attendees) live here, switched on/off in Instellingen.
-- Additive. Seeded once from env PARENTS when empty. Sign-in stays on env PARENTS / Cloudflare Access.
CREATE TABLE parents (
  owner TEXT PRIMARY KEY,          -- "Dan", "Partner"; at most 2 rows (enforced by the settings route)
  email TEXT NOT NULL,             -- trimmed, lower-case
  active INTEGER NOT NULL DEFAULT 1,
  updated_by TEXT,
  updated_at TEXT
);

-- settings_audit gets text old/new values so address changes of a parent can be logged (action 'parent', row = owner, channel = field).
ALTER TABLE settings_audit ADD COLUMN old_text TEXT;
ALTER TABLE settings_audit ADD COLUMN new_text TEXT;
