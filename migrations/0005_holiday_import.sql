-- HC-5: the yearly import finds its Dates again by their import source ref (idempotent update on re-import).
CREATE INDEX source_links_kind_ref ON source_links (kind, ref);
