-- HC-25 / ADR 0013: manual order of cards inside a kanban column. REAL so a card can be dropped between two others (midpoint).
-- Existing rows get 1024, 2048, ... per column in created_at order; new cards are put on top by the app (min - 1024).
ALTER TABLE cards ADD COLUMN position REAL NOT NULL DEFAULT 0;
UPDATE cards SET position = (
  SELECT 1024.0 * COUNT(*) FROM cards o
  WHERE o."column" = cards."column" AND (o.created_at < cards.created_at OR (o.created_at = cards.created_at AND o.id <= cards.id))
);
CREATE INDEX cards_column_position ON cards ("column", position);
