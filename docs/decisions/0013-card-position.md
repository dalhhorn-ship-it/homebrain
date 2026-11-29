# 0013 — Card position scheme for the kanban board

> Status: accepted · Date: 2026-11-29

## Context
HC-25 needs a manual order of cards inside a column that survives reload, with drag-and-drop between any two cards. The client must never invent positions (PRD ipad-kanban-board).

## Options
1. Integer index per column, renumber on every move — simple, but writes the whole column per drop.
2. Linked list (`prev_id`) — one write per move, but ordering needs recursive reads and breaks easily.
3. Fractional `REAL` position, midpoint on insert, renumber only when the gap is tiny — one write per move, plain `ORDER BY`.

## Decision
Option 3. `cards.position REAL NOT NULL DEFAULT 0` (migration 0018). Backfill: 1024, 2048, ... per column by `created_at, id`. New cards go on top (`MIN(position) - 1024`). `PATCH /views/cards/:id` takes `placeAfter` (card id in the target column, or null for top); the server picks the midpoint of the neighbours, `+1024` after the last card, `-1024` before the first. If the gap is under 1e-6 the column is renumbered to 1024 steps first. A card moved to another column without `placeAfter` goes on top there; status follows the column (done iff column done).

## Consequences
One row written per move; order is stable with last-write-wins and no concurrency control. Cards with an unknown column value show in Te doen but are ordered within their raw column. Positions are not unique, so reads sort by `position, id`.
