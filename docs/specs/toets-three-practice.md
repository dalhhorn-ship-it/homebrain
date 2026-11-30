# PRD: Elke toets standaard 3x oefenen

> Status: approved · 2026-11-30 · by user in chat ("Akkoord go"; open questions settled per the recommended answers) · Owner: product-manager · Backlog: M6 / HC-36

## Problem
Dan: "Voor elke toets standaard 3x oefenen in de 2 weken ervoor". Today a test gets one practice card from mail triage (2 days before, clamped to today; PRACTISE_DAYS_BEFORE = 2, triage.ts:273-276) and two from the Plan sheet template "toets" (Oefenen 3 days before, Herhalen 1 day before, plan.ts:45-47). Two entry points, two different results, neither is 3.

## How it works today
- Triage: one card `Oefenen: <title>`, type oefenen, linked via test_date_id, systemKey `triage|oefenen|<dedup_key>`. The store returns the existing card when the key exists, so re-running the same mail does not duplicate (counted as duplicate).
- Plan sheet: template cards are prefilled, Dan can edit or remove them before saving; they are linked to the test (plan.ts:165).
- Toetsen tab groups all cards with the test's test_date_id (buildTests, views.ts:107), so extra cards show up there with no view change.
- A moved test in a later mail only creates a review item ("Verplaatst?", triage.ts:312-320); cards are not moved.

## Goal and success measure
Every test has three spread practice moments before it, whichever way it entered. Measure: no future test shows fewer than 3 (or the maximum possible) open or done practice cards.

## User stories
- As Dan, I want three practice moments for each test without setting them up so that the kids rehearse in time.
- As Dan, I want the same result from mail and from + Plan so that I don't have to know which route made the test.

## Scope
1. Default moments: 10, 5 and 1 day(s) before the test (all inside 14 days). Titles: "Oefenen: <titel>" for the first two, "Herhalen: <titel>" for the last. Reason: matches the Plan wording Dan already sees; numbered titles (1/3) break when fewer than 3 cards are made.
2. Short notice: with D = days from today to the test (test day excluded): D >= 10 uses the fixed offsets. D from 3 to 9: cards on today, today + floor((D-1)/2), and test-1 (all distinct, none in the past, none on the test day). D = 2: two cards (today, test-1). D = 1: one card (today). D = 0 (test today) or past: none.
3. Applies to triage and the Plan sheet; in Plan the three are the prefilled default and stay removable/editable before saving.
4. Re-running triage on the same mail never duplicates: each moment has its own stable key; a test that already has the old single triage card counts that card as its first moment.
5. Moved test date (same test, new date): open cards the system made move to the new computed moments; done cards and cards Dan edited stay as they are.

## Non-goals
Per-subject or per-kid number of moments; weekend/holiday awareness (a moment may land on a Saturday); changes to the test itself; digest changes; changing past or done cards.

## Acceptance criteria
1. Given today 2026-11-30 and a test on 2026-12-20 from triage, when processed, then 3 cards: "Oefenen: X" due 2026-12-10, "Oefenen: X" due 2026-12-15, "Herhalen: X" due 2026-12-19, all linked to the test.
2. Given today 2026-11-30 and a test on 2026-12-07 (D=7), then cards due 2026-11-30, 2026-12-03, 2026-12-06; none before today, none on 12-07.
3. Given a test on 2026-12-03 (D=3), then cards on 11-30, 12-01, 12-02, one per day.
4. Given a test on 2026-12-02 (D=2), then exactly 2 cards (11-30, 12-01); on 2026-12-01 exactly 1 card (11-30); on 2026-11-30 none.
5. Given the same mail processed twice, then the card count for that test stays 3 and the second run reports them as duplicates.
6. Given a test that has only the legacy single triage card, when its mail is re-run, then it ends with 3 cards in total, not 4.
7. Given a test created in + Plan with type toets on 2026-12-20, then the sheet is prefilled with the same 3 cards and dates as AC 1; removing one before saving saves only two.
8. Given a test moved from 2026-12-20 to 2026-12-27, when the move is applied, then open untouched system cards are due 2026-12-17, 2026-12-22, 2026-12-26; a done card keeps its date; a card whose date Dan changed keeps it.
9. Given Plan undo of a saved test, then all three cards are removed as today (the existing untouched-card check applies to each).

## UX / behaviour notes
Cards appear in the Toetsen tab and the kanban as today. Kid and owner as today. Triage summary line counts the extra cards.

## Risks and assumptions
Riskiest: three cards per test is too much noise on the board; test with the first real week and let Dan delete cards. Assumption: "moved test" detection reuses the existing review flow, so AC 8 may need Dan's accepting the "Verplaatst?" item first.

## Effort and sequencing
M. One shared rule for both entry points (value lane). Related: docs/specs/kanban-toets-subtitle.md (shows test date on these cards; independent).

## Open questions
1. Existing upcoming tests with one or two practice cards: top up to three as a one-off data change, run only on your explicit yes, never touching done cards? Recommended: yes.
2. Moved test date (scope 5): move open system cards automatically, or only flag them? Recommended: move automatically after the "Verplaatst?" item is accepted.
