-- HC-51 (ADR 0020): a held-back near-duplicate proposal lives on its review item. Additive, nullable JSON; only reason 'possible_duplicate' uses it.
ALTER TABLE review_items ADD COLUMN payload TEXT;
