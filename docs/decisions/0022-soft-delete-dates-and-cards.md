# 0022 — Soft delete of Dates and cards (swipe, undo)

> Status: accepted · Date: 2026-12-05 · Inputs: docs/specs/mobile-cockpit-dws.md (HC-61, criteria 20-25) · Design: docs/design/mobile-cockpit/design-de.md section D · ADR 0003 (B3, T2, T14)

## Context
HC-61 lets a parent swipe a Date or task row away and undo it for 8 seconds. Today there is no delete route for Dates or cards. A hard delete would let a later mail with the same content create the row again (Dan: mail-sourced Dates may be deleted, but must stay gone), and could not be undone.

## Options
1. Hard delete plus a "tombstone" table. Needs a migration and every reader to check it. Rejected.
2. Soft delete in place. Dates: status `rejected` (already hidden everywhere, already skipped by the approval and near-duplicate logic; the row keeps its dedup key, so `createDate` merges a later mail into it instead of creating a Date). Cards: no status fits (`open|done` CHECK), so the free-text `column` becomes `deleted`; `listCards()` leaves those out, the row keeps its `system_key`, so `createCard` still dedupes. No migration. Chosen.
3. A `deleted_at` column on both. Cleaner, but a migration is applied by hand (docs/policies), and old code would break on the filter until then. Rejected for now.

## Decision
Option 2. Four parent-only routes in the views feature, behind the same session guard and CSRF origin check as the other app routes (no new surface for the automation token or the wall link, ADR 0003 B3, B4):
- `POST /api/app/dates/:id/remove` sets status `rejected`; answers `{ok, previous}`. 404 unknown, 409 `not_deletable` for what the PRD forbids (`dateDeletable` in views.ts: Schema ids are not rows at all, holidays, study days, multi-day items, `proposed`). Idempotent.
- `POST /api/app/dates/:id/restore {status: proposed|confirmed}` is the undo; only a rejected Date moves (409 otherwise), an already restored one answers 200.
- `POST /api/app/views/cards/:id/remove` and `/restore {column}` do the same for cards.
Bodies are strict zod schemas; the 64 KB cap applies. The UI sends the status or column it showed, so undo restores the previous state. A removed Date's practice cards stay (they only lose their test day).

## Consequences
- A parent can also "restore" a Date rejected in Controleren through the route; it is parent-only and the UI never offers it.
- A removed card's column text `deleted` is a convention; `columnOf` is never reached for it because `listCards()` filters it. Direct SQL readers of `cards` (plan undo, invites target lookup by key) are unaffected.
- Tests: `src/features/views/server.test.ts` (routes), `src/features/triage/domain/triage.test.ts` (a soft-deleted Date counts as existing, no recreation of Date or practice cards).

## Review follow-ups (accepted)
- `restore` can resurrect any rejected Date, including one rejected by triage rather than deleted by swipe. Accepted: restore is parent-only and the parent chooses the status.
- A deleted card is not found for PATCH, move and tick (404, wall tick likewise) so it cannot be silently un-deleted; its "Wie gaat er?" card no longer counts as an owner for the work-calendar busy block. Removing an already rejected Date answers 409.
