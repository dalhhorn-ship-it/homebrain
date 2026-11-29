-- HC-13: one row per digest actually sent; (week_start, recipient) makes the Sunday job idempotent.
CREATE TABLE digests_sent (
  week_start TEXT NOT NULL,
  recipient TEXT NOT NULL,
  sent_at TEXT NOT NULL,
  PRIMARY KEY (week_start, recipient)
);
