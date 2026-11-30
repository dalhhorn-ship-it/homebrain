# PRD: Toets-datum als subtitel op taakkaarten

> Status: approved · 2026-11-30 · by user in chat ("akkoord") · Owner: product-manager · Backlog: M6 / HC-34

## Problem
Dan (parent) sees practice cards on the Taken board such as "Oefenen: Topografie 'Groningen'" (kid Loui, due "za 5 dec"). The card shows only the practice moment's own due date. The date of the test it prepares for is not on the card, so he cannot tell how close the test is without opening the Toetsen tab.

## Goal and success measure
Every task card linked to a test shows the test day at a glance. Success: Dan can read the toets date on any linked card in Bord, Lijst and the Overzicht task list without navigating.

## Users and user stories
- As a parent, I want the toets date under the title of a practice card so that I see how urgent the practice is relative to the test.

## Scope
- Server adds the linked test's civil day (`testDay`) to the card view; no migration, no new stored data.
- A subtitle line directly under the title: `Toets: <weekday day month>` (e.g. "Toets: di 8 dec"), in the same format as the card's due date (`formatDay`).
- Shown wherever a card is rendered from a CardView: Bord (`KanbanCard`), Lijst and Overzicht (`TaskRow`), for open and done cards. `CardItem` is currently only used in tests; it is not changed.
- The existing due date stays as is (the practice moment).

## Non-goals
- Changing how practice cards are created or their due dates (triage, Plan template).
- Editing the test date from the card.
- Cards of kind oefenen without a linked test: no subtitle, no backfill.
- Test title in the subtitle (the practice card title already contains it).
- Digest email changes; Toetsen tab changes.

## Acceptance criteria
1. Given a card with `test_date_id` pointing to a date on 2026-12-08 that is not rejected, when the board (Bord) is shown, then the card shows "Toets: di 8 dec" directly under its title.
2. Given the same card, when shown in Lijst and in the Overzicht task list, then the same subtitle appears under the title.
3. Given the card is done, when shown anywhere, then the subtitle is still shown.
4. Given a card with `test_date_id` null, when shown, then no subtitle and no empty line are rendered.
5. Given a card whose test date is rejected or deleted (id null or unresolved), when shown, then no subtitle is rendered.
6. Given a test date in the past, when the card is shown, then the subtitle is still shown, with the muted style (no extra "past" marker or logic).
7. Given a card with a subtitle, then its own due date, late marker, kid chip and owner controls render unchanged.
8. Given a card view, then `testDay` is a civil Amsterdam day (`YYYY-MM-DD`) or null, and no migration is required.
9. Given a screen reader, the subtitle reads as text ("Toets: ...") and is not conveyed by colour alone.

## UX / behaviour notes
- Subtitle is a muted, smaller line under the title; card height grows only for linked cards.
- Timed tests use the civil day only (no time).

## Risks and assumptions
- Assumption: a test with a rejected status or deleted row should not be advertised on a card. Cheap to check in unit tests on the card-view builder.
- Card views are built in several places (`buildTasks`, `buildOverview`, `buildTests`, server single-card responses); all must receive the dates, or the subtitle is missing in some views. Cover by tests per view.

## Effort and sequencing
S. One slice: view model field plus rendering in two components, with tests. No dependencies.

## Open questions
None.
