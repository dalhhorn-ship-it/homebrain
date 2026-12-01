# 0020 — Near-duplicate proposals live on the review item

> Status: accepted · Date: 2026-12-01

## Context
HC-55 (docs/specs/triage-near-duplicates.md) holds back a triaged Date when it looks like an existing one and asks the parent to merge or keep apart. Until decided, the proposed item (title, day, kid, time, notes, source) must be stored somewhere, nothing may appear on wall/print/delivery, and re-runs must not create a second proposal for the same pair. `review_items` today only points at an existing target (`target_type`, `target_id`) and has no room for an item that does not exist yet. Data is small (one family).

## Options
1. **Nullable `payload` JSON column on `review_items`** (one `ALTER TABLE ADD COLUMN`). Pros: smallest additive change, one row per proposal, lifecycle (open/decided, claim/reopen) reused, list endpoint reads one row. Cons: JSON not schema-checked by SQLite (validated with zod on read/write); pair lookup via `json_extract` (no index, fine at this size).
2. **New `pending_proposals` table** (id, review_id, pair_key UNIQUE, proposal JSON, decision). Pros: unique index enforces idempotency; clearer separation. Cons: second table and join for one review reason, two writes to keep in sync, more migration and test surface.
3. **Create the Date with status `proposed`** and hide it from wall/print/delivery. Pros: no schema change. Cons: every reader of `dates` must filter it (wall, print, delivery, digests, dedup), easy to miss one and leak a duplicate, which is the bug being fixed.

## Decision
Option 1. `review_items.payload TEXT NULL` (migration 0030), used only by `reason='possible_duplicate'`; target is the existing Date. The decision (`merge`/`apart`) is written into the payload; `state` becomes `approved` for both, so the `state` CHECK constraint is not rebuilt. Decisions go through the existing `POST /review/:id/accept` with a `decision` field; `discard` is refused for this reason.

## Consequences
- Easier: no new table, the review queue lifecycle and idempotent claim are reused; nothing to filter in wall/print/delivery.
- Harder: payload shape is a contract held in code (zod schema in review domain); idempotency relies on triage runs being sequential. If runs ever overlap, add a `pair_key` column with a unique index (option 2's strength).
- Measure: number of `possible_duplicate` items per run and merge vs apart ratio, to tune the 0.6 threshold.
- "Apart houden" when the proposal has the same dedup key as the existing Date (all-day vs timed): the new Date is created under a distinct key (`kind~<hash of pairKey>|...`) so it is not swallowed; practice cards attach to the new Date. A merge whose filled kid makes the existing key clash answers 409 with a Dutch message and the card stays open.
