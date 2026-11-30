# PRD: Wallboard "Mijn week" with tickable week tasks

> Status: draft · Owner: product-manager · Backlog: not yet added (to be proposed after approval)

## Problem
Dan's ask: "Verander de wallboard naar dit, ze moeten ook taken kunnen aftikken." The kids (Loui, Edial) should see their own week on the wall tablet and tick off their tasks themselves. Today the wall (HC-15, docs/specs/hc-phase1b-loui.md) is a list of the next 3-5 key dates; "Alleen Loui" adds his tests and this week's practise moments. It cannot show the day-by-day week (school, BSO, sport) and kids cannot do anything on it.

## What the wall is today (investigated)
- Page: `public/wall.html` + `public/wall.js`, static, no app code. Opened as `/wall#t=<token>`; the token is in the URL fragment, sent only as a bearer header. Wake lock, refresh every 5 minutes, offline hint.
- Data: `GET /api/wall/dates`, wall zone, bearer token only. The guard rejects every method except GET (403), rate-limits failures, compares a hash in constant time. One active link at a time (a new link revokes the old); mode `family` or `loui`.
- Content: next 5 dates (title, day, time, first name in family mode); in `loui` mode also his tests and open practise cards of this week. No cards other than titles of practise moments.
- Set up by signed-in parents in Meer > Wandscherm (`src/features/wall/ui`, `server.ts`).
- Threat model (ADR 0003): T8 and B4 define the wall token as "read-only, narrow", GET only. **Ticking makes it a write surface; this PRD changes that trust boundary.**
- Existing material to reuse: `src/features/loui-week` already builds a kid's week (Schema entries via `occurrences()` per ADR 0014, dated tests/events, practise/bring cards) for any kid via `?kid=`, in the parent zone.

## Goal and success measure
Traces to GOAL outcome "For Loui" (and Edial, criterion 7): a child can read his week and mark his tasks without a parent or a login. Success: after 4 weeks both kids tick tasks on the wall themselves on most school days (parent report), and no wrong-kid or lost tick is reported.

## Users and user stories
- As a kid, I want to see my whole week with today highlighted so that I know what comes.
- As a kid, I want to tap a task to tick it, and tap again to undo, so that I can check things off myself.
- As a parent, I want the wall to be able to change nothing except ticks, and to revoke it, so that a shared link stays safe.

## Scope
Replace the wall page with "Mijn week", Dutch UI, iPad landscape (1024x768) first:
- Header "Mijn week", week number and date range, kid switch, buttons "<", "Vandaag", ">".
- Seven day columns Ma-Zo, today highlighted and labelled "Vandaag". Blocks show time range, title, category tag (School, BSO, Sport, Toets, Event). Empty day: "Vrije dag, geen vaste blokken".
- Bottom: "Weektaken", progress "n / m klaar", big task tiles with checkbox; done tiles struck through.
- New wall write endpoint for tick/untick only (see Security).
Decisions (recommended, one each):
1. **Kid choice:** one wall link, a kid switch (Loui | Edial) in the header; the last choice is remembered on the device. Reason: one tablet, one link today; a per-kid link would force a second link model. The old "Hele gezin / Alleen Loui" link choice in Meer is replaced by this (kid switch is on the wall itself).
2. **Blocks:** Schema entries for that kid (school, BSO, sport via the existing `occurrences()`, honouring holidays and exceptions) plus that kid's confirmed, family-visible dated items that week (tests, events; family-wide events included). Category tag from entry type / date kind. No new data entry. School times come from Schema (the draft top-tabs PRD seeds them); until that ships, school blocks follow what `loui-week` shows today.
3. **Weektaken:** that kid's cards of type taak, oefenen, meenemen, with a due date in the shown week, plus open ones overdue from earlier (shown as "te laat"). Done this week stay visible, struck through. Max 7 tiles shown, ordered open first then by due date then title; more than 7 shows a "+N meer" note (never silent). Progress counts shown tasks only.
4. **Navigation:** "<" / ">" move a week, "Vandaag" returns to the current week; after 5 minutes without touch the wall returns to the current week and the saved kid. Data refreshes every 5 minutes (testable via the existing `refresh` override) and after every tick.
5. **Disappears:** the "next key dates, whole family" list and the family-wide mode. Acceptable because dated items for the kid appear in the week columns; dates further than this week are only reachable with ">". Dan to confirm (Q2).
6. **Look:** the build uses the existing design system (tokens, touch size 44px minimum, no emoji, status never by colour alone), not the monochrome wireframe. Day theme or Night follows the design-system default; a kid colour may mark the active kid.

## Security: what a wall viewer may change
- Allowed: set a card's done state true or false, only for cards that are type taak/oefenen/meenemen, belong to a kid (not kid-less, not parent cards), and are shown on the wall. Nothing else: no create, edit, move, delete, no other card fields, no other tables.
- Undo: every tick can be undone by tapping again; a done card stays visible that week. Repeated requests are idempotent.
- Every tick is audit-logged (card id, new state, time, no token).
- Both kids' tasks are tickable from the one link (the link holder is the household device). Accepted risk: a kid can tick a sibling's task; mitigated by undo and the log.
- The write path gets its own narrow route behind the same bearer token and rate limit; all other wall methods stay forbidden. The app's other writers stay parent-session only.
- Needs an **architect check and a new ADR** (amending ADR 0003 T8/B4: "wall token is read-only" becomes "read plus tick/untick of kids' own task cards") before build, with a threat-model row for a leaked link that can now also tick tasks (impact: low, reversible, logged). The response must still carry only titles, times, categories, first names; no notes, owners, mail text or other kids' items beyond the selected kid.

## Non-goals
Adding or editing tasks or Schema from the wall; parents' cards or parent view; rewards, streaks, gamification; per-kid links; a family-wide "next dates" view; print page changes.

## Acceptance criteria
1. Given a valid link, when `/wall#t=<token>` loads, then "Mijn week" shows the week number and range, 7 columns Ma-Zo, and today's column labelled "Vandaag".
2. Given Loui's Schema entries and a dated test that week, when the week renders, then each shows in the right day with time range, title and category tag; an entry on a school holiday is absent.
3. Given a day with no blocks, then its column shows "Vrije dag, geen vaste blokken".
4. Given two kids, when the kid switch is set to Edial, then no item of Loui, no kid-less card and no parent card appears; after reload the choice is remembered.
5. Given 3 open and 1 done task cards of the kid in the week, then 4 tiles show, the done one struck through, and progress reads "1 / 4 klaar".
6. Given 9 qualifying tasks, then 7 tiles show, open and most urgent first, and "+2 meer" is visible.
7. Given an open task, when the kid taps its tile, then it shows done at once and the card is done in the parent app after the next load; tapping again reopens it (undo).
8. Given the tick request fails or is offline, then the tile returns to its previous state and shows "Opslaan lukte niet, probeer opnieuw"; nothing is silently lost.
9. Given the wall token, when any request other than GET of the week and the tick/untick of an eligible card is made (create, edit, other fields, kid-less or parent card, unknown id), then it is rejected (4xx) and nothing changes; tests cover each.
10. Given a revoked, missing or malformed token, then the tick endpoint returns 401 and the page shows "Deze link werkt niet meer".
11. Given the wall idle 5 minutes on another week, then it returns to the current week and the saved kid.
12. Given "<", ">" and "Vandaag", then the week and range change accordingly; all controls are at least 44px at 1024x768 and the page needs no scroll for 7 blocks per column and 7 tiles (else columns scroll, not the page).
13. Given the page renders text from titles, then it is set as text, never markup; the token never appears in a path, query or log; CSP stays strict.
14. Given the Meer > Wandscherm screen, then it still creates and revokes the link, without the family/Loui choice.

## UX / behaviour notes
Empty week: "Geen taken deze week". Offline: last data stays with "Offline, laatste gegevens getoond". Wake lock stays. Loui and Edial may differ in icons today (print page); wall uses tags with words, no emoji.

## Risks and assumptions
Riskiest: a token that can write is a bigger leak. Test: ADR plus tests in criteria 9-10, tick log. Assumption: Schema and kid-assigned cards are populated for both kids; a kid with no kid-assigned cards sees an empty task area (check data before build). Assumption: block data matches what `loui-week` already computes.

## Effort and sequencing
M-L. Slice 1: ADR plus architect check (S, blocks all). Slice 2: week read model for the wall plus the new page, read-only (M). Slice 3: tick/untick endpoint, undo, log (S-M). Slice 4: idle return, polish (S). Depends on HC-15, HC-14/28, Schema (ADR 0014).

## Open questions (Dan)
1. Kid choice: one link with a kid switch (recommended) or one link per kid?
2. OK that the family "next dates" list goes away (recommended yes; dated items show in the week)?
3. Should a kid be able to tick the other kid's tasks (recommended yes, undo plus log, simpler)?
