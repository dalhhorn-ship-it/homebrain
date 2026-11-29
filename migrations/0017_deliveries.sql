-- HC-20a / ADR 0007: outbound delivery outbox. The app decides every outbound action; a separate delivery run carries it out.
-- At most one open (pending or claimed) item per (target, item_key): a newer plan replaces a pending one.
CREATE TABLE deliveries (
  id TEXT PRIMARY KEY,
  op TEXT NOT NULL CHECK (op IN ('event.create', 'event.update', 'event.cancel', 'mail.send')),
  target TEXT NOT NULL,
  item_key TEXT NOT NULL,
  idem_key TEXT NOT NULL UNIQUE,
  payload TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('pending', 'claimed', 'done', 'gone', 'failed', 'uncertain', 'expired', 'superseded')),
  attempts INTEGER NOT NULL DEFAULT 0,
  lease_until TEXT,
  external_id TEXT,
  code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX deliveries_one_open ON deliveries (target, item_key) WHERE state IN ('pending', 'claimed');
CREATE INDEX deliveries_state ON deliveries (state, created_at);

-- Echo tripwire: when set, the outbox serves nothing until a parent clears the matching review item.
CREATE TABLE delivery_halt (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  tripped_at TEXT NOT NULL,
  reason TEXT NOT NULL
);

-- The publisher gains a 'queued' state (an outbox item is open); SQLite cannot alter a CHECK, so rebuild the table.
CREATE TABLE calendar_events_new (
  target TEXT NOT NULL,
  item_key TEXT NOT NULL,
  date_id TEXT,
  external_id TEXT,
  state TEXT NOT NULL CHECK (state IN ('queued', 'sent', 'failed', 'held_back', 'hidden', 'cancelled')),
  hash TEXT NOT NULL DEFAULT '',
  budget_key TEXT NOT NULL,
  sent_month TEXT,
  attendees TEXT NOT NULL DEFAULT '[]',
  last_error TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (target, item_key)
);
INSERT INTO calendar_events_new SELECT target, item_key, date_id, external_id, state, hash, budget_key, sent_month, attendees, last_error, updated_at FROM calendar_events;
DROP TABLE calendar_events;
ALTER TABLE calendar_events_new RENAME TO calendar_events;
CREATE INDEX calendar_events_month ON calendar_events (budget_key, sent_month);
