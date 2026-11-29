-- HC-11 invite publisher: one row per published calendar item per target (the app is the single writer).
-- external_id is the calendar event id (idempotency); hash is the last successfully published content.
CREATE TABLE calendar_events (
  target TEXT NOT NULL,
  item_key TEXT NOT NULL,
  date_id TEXT,
  external_id TEXT,
  state TEXT NOT NULL CHECK (state IN ('sent', 'failed', 'held_back', 'hidden', 'cancelled')),
  hash TEXT NOT NULL DEFAULT '',
  budget_key TEXT NOT NULL,
  sent_month TEXT,
  attendees TEXT NOT NULL DEFAULT '[]',
  last_error TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (target, item_key)
);
CREATE INDEX calendar_events_month ON calendar_events (budget_key, sent_month);
