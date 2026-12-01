# PRD: Toetsen overview shows deadlines only

> Status: approved · 2026-12-01 · by Dan ("ok") · Owner: product-manager · Backlog: M6 / HC-52

## Problem
Dan: "In toetsenoverzicht niet de oefenmomenten tonen alleen deadlines." The Toetsen tab shows a big card per test with a counter, tick boxes and a list of practice moments. That buries the one thing the overview is for: which test is when. Practice moments already appear elsewhere (Taken, Mijn week, wall).

## Goal and success measure
The Toetsen tab reads as a deadline list: every test, per kid, in date order, at a glance. Success: Dan sees only tests and dates there, with no practice-moment content.

## Users and user stories
- As a parent, I want the Toetsen tab to list only tests with their dates so that I see the deadlines without noise.

## Scope
- Toetsen tab (TestsView): each test is one compact row with title, kid tag, date (deadline) and mail link.
- Keep grouping per kid and date order.
- Removed from the tab: practice-moment list, tick boxes, "x/y geoefend" counter, "Nog geen oefenmomenten" note.
- Empty-state text no longer mentions "met oefenmomenten".

## Non-goals
- No change to how practice moments are generated (HC-36 stays as is).
- No data changes; no moments deleted. They still appear as cards on Taken, Mijn week and the wall.
- No new ways to tick off or reach moments from the Toetsen tab.

## Acceptance criteria
1. Given tests with practice moments, when TestsView renders, then each test shows title, kid tag, date and mail link (if present).
2. Given the same data, then no practice-moment titles, tick boxes, due dates of moments, "geoefend" counter or "Nog geen oefenmomenten" text appear in the view.
3. Given tests for several kids and dates, then they are grouped per kid and ordered by date as today.
4. Given a test without practice moments, then it renders identically to one with moments.
5. Given no tests, then the empty state does not mention "oefenmomenten".
6. Given the data store, then practice-moment cards still exist and show on Taken / Mijn week / wall unchanged.

## UX / behaviour notes
One row per test, compact. Past tests behave as today (no new rules). Phone layout: row wraps, date stays visible.

## Risks and assumptions
- Assumption: the tick boxes on the Toetsen tab are not the only way parents tick moments; Taken and Mijn week cover it. Existing tests asserting the removed elements need updating.

## Effort and sequencing
S, one slice, no dependencies.

## Open questions
None blocking.
