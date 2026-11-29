-- HC-8 review queue: a discarded item is kept as title + reason only (no body, no proposal details).
CREATE TABLE review_discards (
  review_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  reason TEXT NOT NULL,
  discarded_at TEXT NOT NULL
);
