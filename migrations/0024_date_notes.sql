-- HC-35 slice 3 / ADR 0015: optional free notes on a Date (mirrors cards.notes). Plain text, never HTML. Additive: old code keeps running.
-- Apply to the live database (with Dan's yes) BEFORE the code that writes it is deployed.
ALTER TABLE dates ADD COLUMN notes TEXT NOT NULL DEFAULT '';
