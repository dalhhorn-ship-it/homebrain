-- HC-28: RFC 822 Message-ID of the mail a source link points at (for the "Open mail" Gmail search link). Nullable; old rows stay null.
ALTER TABLE source_links ADD COLUMN rfc_id TEXT;
