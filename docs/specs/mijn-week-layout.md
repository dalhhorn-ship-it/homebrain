# PRD: Mijn week layout: compact header, chronological blocks, theme toggle, task progress

> Status: approved · 2026-12-01 · by user in chat · Owner: product-manager · Backlog: HC-51

## Problem
Dan (2026-12-01, file weekly_view_ui_improvements_prompt.md) finds Mijn week hard to read on the iPad and wants it to match a white wireframe (not attached, see open questions):
1. Untimed blocks (BSO, day part "middag") sort above `08:30 School`. This is by design today: `byStart` in src/features/my-week/domain/my-week.ts:62-63 sorts a missing start as "" so it comes first (and a unit test asserts "untimed first"). For a parent it reads as wrong order.
2. Block cards are one horizontal line (time, title, tag); long titles ("BSO Hoe...", "Zwem...") are truncated. Print shows `08:30-14:30` already (print.ts `timeText`); the screen shows less.
3. Controls take three rows (child filter, week nav + print, a print hint paragraph, section.tsx:39-50), so grid plus tasks need page scroll on an iPad.
4. The theme can only be changed in Meer > Instellingen (HC-50), not where Dan reads the week.
5. Tasks show "x / n klaar" only; done state and the Edial solid / Loui dashed distinction are weak.

## Goal and success measure
Parent-usability: read the week at a glance on an iPad and print it cleanly. Measure: at 1024x768 landscape a normal week (see AC 8) shows header, grid and tasks without page scroll; no truncated title; blocks in time order. Traces to GOAL.md parent-usability outcomes (confirm exact line at approval).

## Users and user stories
- As a parent, I want blocks in time order so that the day reads morning to evening.
- As a parent, I want full titles on each card so that I can tell BSO Hockey from BSO Computer.
- As a parent, I want one compact control row so that the whole week fits on the iPad.
- As a parent, I want to flip light/dark next to the week so that I do not dig through Meer.
- As a parent, I want to see task progress at a glance and which tasks are done.

## Scope
Screen (Mijn week tab, both "Allebei" and single kid) plus shared block ordering. Slices, in order: (a) ordering + card layout (S), (b) single header row + fit (S/M), (c) theme toggle (S), (d) task progress and done state (S).

1. **Theme toggle** in the header row, next to Afdrukken (A4). Control: 3-way segmented (Systeem | Licht | Donker), icons only below 1100 px width, that reads and writes the same stored setting as Instellingen (`localStorage["theme"]`, src/ui/theme.ts). No second setting.
2. **Order rule (decided):** within a day, blocks with a start time sort by start time ascending; all blocks without a start time come after all timed blocks, ordered by day part (ochtend, middag, avond, then items without a day part such as all-day Toets), and alphabetically by title within the same day part. Reason: fixes the reported bug, close to real life, no guessing of a clock time. Show `start–end` (en dash) when end is known, else `start`; untimed shows no time line. The rule lives in the shared domain sort, so wall, print and weekmail follow it (one rule everywhere); see open question 2.
3. **Card:** stacked: line 1 time, line 2 full title wrapping to as many lines as needed, line 3 compact category badge (School/BSO/Sport/...). No ellipsis.
4. **Header row:** child filter, week nav (`< Vandaag >` + "Week 49 · 30 november t/m 6 december"), theme toggle, Afdrukken (A4) in a single row. The print hint text (PRINT_HINT) moves to the print button's `title`/tooltip (and `aria-label` stays "Afdrukken (A4)"); it is no longer in the canvas.
5. **Tasks:** segmented progress (one segment per task, filled when done) next to "x / n klaar"; done tasks get strikethrough text and a muted background; Edial = solid border, Loui = dashed border kept in grid and task tiles.

## Non-goals
- No change to which blocks or tasks are shown, to the print layout beyond the new order and the print hint, or to the Saturday mail design.
- No new palettes: reuse `night`/`day` tokens. Print stays black on white regardless of theme.
- No new theme storage, no per-user theme.
- No change to the wall's own day/night behaviour.
- No drag/reorder, no editing of blocks. No new categories.
- Not solving task overflow cues: that stays HC-45 (docs/specs/wall-more-cue.md).

## Acceptance criteria
1. Given Mijn week, when the header row is viewed, then the theme toggle sits in the same row as Afdrukken (A4), and it offers Systeem, Licht, Donker as a 3-way segmented control with 44 px targets.
2. Given a theme chosen in the header toggle, when Meer > Instellingen is opened (or the page reloaded), then Thema shows the same choice, and vice versa; only `localStorage["theme"]` is used.
3. Given Licht or Donker, when Afdrukken (A4) is opened, then the print page is unchanged (light, black on white).
4. Given Licht, when Mijn week is viewed, then background is white or near white, text is dark, borders light grey, badges soft-tinted, with text contrast at least 4.5:1 and UI contrast at least 3:1.
5. Given a day with `School 08:30-14:30`, `BSO` (no start, day part middag), `Voetbal 16:00-17:00` and `Bsoep 07:00-07:30`, when the day is shown, then the order is Bsoep, School, Voetbal, BSO.
6. Given a day with two untimed blocks `BSO Hockey` and `BSO Computer`, when shown, then both are after every timed block, ordered alphabetically (BSO Computer, BSO Hockey). Given untimed blocks with day parts avond, ochtend and none, then the order is ochtend, avond, none.
7. Given a block with start and end, when shown, then the time line reads `08:30–14:30`; with start only `08:30`; untimed has no time line. Given print, wall and weekmail, then the same order applies.
8. Given any card with a title of 40 characters in a narrow day cell, when shown, then the full title is visible (wrapped), the card order of lines is time, title, badge, and no `text-overflow: ellipsis` is applied to titles.
9. Given 1024x768 landscape and 1180x820, one kid with 5 blocks per day on 5 days and 7 tasks (a "normal week"), when Mijn week is opened, then header, grid and tasks are visible without page scroll; the same for "Allebei" with the existing board layout.
10. Given the header row at 744, 768 and 1024 px width, then child filter, week nav, theme toggle and print are on one row at 1024 and wrap or scroll cleanly (no overlap, no clipped control) below it.
11. Given the page, when viewed, then the text "Randloze afdruk" (PRINT_HINT) is not in the page body, and the print button has the same text as `title`.
12. Given 5 tasks of which 2 are done, when shown, then the counter reads "2 / 5 klaar" with 5 segments, 2 filled; ticking a task updates both immediately; with 0 tasks neither is shown; with more than 7 tasks the segments equal the total tasks.
13. Given a done task, when shown, then its text is struck through and its background muted, and the tile stays in place (existing no-reorder rule); un-ticking restores it. State is also conveyed without colour alone (strikethrough).
14. Given Edial and Loui blocks and tasks, when shown in grid and tasks in both themes, then Edial borders are solid and Loui borders dashed in both places.

## UX / behaviour notes
- Done state must keep contrast of at least 4.5:1 for muted text.
- Unit test must change: "tags Schema entries and sorts them by start, untimed first" (my-week.test.ts:32) becomes "untimed last".
- Toggle choice: a 3-way segmented control fits the HC-50 pattern but costs width; a single cycle button with an icon and label ("Thema: Licht") is the compact option. Designer/architect decides within AC 1 and 10.
- Shared sort means a Toets (all-day) now appears after timed lessons on the wall; see open question 2.

## Risks and assumptions
- Riskiest: fitting everything on 1024x768 without scroll while cards get taller (stacked, wrapping). Test early with the real board at 5 and 7 blocks per day; if it does not fit, the fallback is smaller type or capping and handing the overflow to HC-45's "+N meer".
- Assumption: "normal week" = at most 5 blocks per day and 7 tasks; heavier weeks may still scroll inside the board.
- Assumption: the wireframe adds nothing beyond the text of the request (not attached).
- Order rule hides when an untimed all-day item matters (Studiedag, Toets): accepted, they sit under the timed blocks.
- Overlaps HC-45 (same 1024x768 fit and task panels); build HC-51 first or together to avoid reworking the same CSS.

## Effort and sequencing
M overall (4 small slices, one view, one shared sort rule). Value lane. Order: ordering + card (a), header row + fit (b, riskiest, tests the fit assumption), theme toggle (c, reuses HC-50), tasks (d). Depends on HC-48/50 (done); coordinate with HC-45. Needs no new ADR.

## Open questions
1. The white wireframe was not attached. Please send it, or confirm the text alone is enough (layout, spacing and badge colours are then our call).
2. Should the new order also apply to the wall, print and weekmail (recommended: one rule everywhere), or only the Mijn week screen?
3. Untimed rule: untimed after all timed (chosen), or BSO "middag" blocks placed by day part (after School, before late sports)? The first is simpler; the second is closer to real life.
4. Theme toggle: compact cycle button (recommended, saves width) or 3-way segmented control?
5. Should all-day items (Toets, Studiedag) stay at the top of the day as a banner instead of going last?

## Decisions (2026-12-01, Dan: "bouw akkoord" on the recommendations)
1. No wireframe; the text and docs/design/mijn-week-layout/design.md decide layout, spacing and badge colours.
2. The new order applies everywhere: Mijn week, wall, print and weekmail.
3. Untimed blocks come after all timed blocks, by day part (ochtend, middag, avond, none), then alphabetical.
4. Theme toggle is a 3-way segmented control (Systeem | Licht | Donker); icons only when narrow.
5. Print hint: in the print button's `title` and kept on the printed page; not on the screen canvas. All-day items follow rule 3 (assumption, no banner).
6. HC-45 ("+N meer") is built right after HC-51 to cover weeks with more tasks.
