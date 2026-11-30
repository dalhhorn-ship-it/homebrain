-- HC-42 / TD-049: the column a card had when it was ticked, so unticking puts it back there (on top, ADR 0013). Additive only.
-- NULL = nothing remembered (cards ticked before this change): unticking then goes to "todo". Apply to the live database only after Dan's explicit yes.
ALTER TABLE cards ADD COLUMN prev_column TEXT;
