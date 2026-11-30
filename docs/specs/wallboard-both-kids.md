# PRD: Wallboard "Allebei" (both kids on one wall view)

> Status: draft · Owner: product-manager · Backlog: M6 / follow-up to HC-37 (id to assign)

## Problem
Dan: "creer ok een wallboard voor alle kids (max 2)", with a wireframe "WEEKOVERZICHT — 2 KINDEREN". The wall (HC-37, docs/specs/wallboard-my-week.md, ADR 0016) shows one kid at a time behind a switch Loui | Edial. On the family tablet a parent or kid has to flip to compare, and cannot see in one glance what the whole household does this week.

## Goal and success measure
Serves GOAL outcome "For Loui" and criterion 7 (Edial): both kids' weeks readable on the one wall. Success: after 2 weeks Dan leaves the tablet on "Allebei" and both kids still tick their own tasks there (parent report); no wrong-kid tick reported.

## User stories
- As a parent, I want both kids' weeks on one screen so that I see clashes and who is where.
- As a kid, I want my row and my tasks easy to find so that I tick the right ones.

## Scope
Built on HC-37 (the existing week read model, tick route, navigation, idle return). Dutch UI, iPad landscape.
1. **Kid switch** gets a third choice "Allebei" beside the kid names. Saved on the device like today (`wall.kid`). **Default: "Allebei"** on a device with no saved choice (recommended: the family tablet serves both kids; a per-kid view is one tap away; the saved choice still wins).
2. **"Allebei" view** (the wireframe): header with week label, "<", "Vandaag", ">" and the switch; a grid with one row per kid and seven day columns (today marked "Vandaag"); blocks show time range, title, tag in words; an empty cell shows "Vrij". Below, two task panels side by side, each with kid name, "n / m klaar", progress and tick tiles, max 7 and "+N meer" per kid, same task rule as the single view. Ticking and undo work as in HC-37.
3. **Telling kids apart** by first-name label on every row and panel plus a second cue (solid vs dashed border and a hatch/pattern on the second kid), never colour alone. Real first names, no ages.
4. **Fit:** no horizontal scroll at 1024x768 and 1180x820. If height runs out, the header and week grid stay and the two task panels scroll inside themselves (never the page); blocks may compact (time and title, one line) before the panels scroll.
5. **Edge cases:** one kid in the family: no "Allebei" choice, single view only. More than two kids (Dan's "max 2"): out of scope; the wall shows "Allebei" for the first two kids by name and the switch lists the others singly. Saved kid that no longer exists: fall back to "Allebei".
6. **Data:** reuse the existing week route once per kid (two requests) or one combined response: architect's call. Constraint: the wall token's read scope does not widen (same fields, same kids, same -4..+8 week range as switching kids today).

## Non-goals
Per-kid colour as the only cue; ages (the kids table has only id and name, no birth date; adding one is not worth it); drag and drop; editing or adding anything; more than two kids side by side; phone layout; changes to print ("Print beide" exists) or the Saturday mail; copying the monochrome wireframe (the design system applies, as in HC-37).

## Acceptance criteria
1. Given two kids and no saved choice, when the wall loads, then "Allebei" is selected and shows both kids.
2. Given "Allebei", when the week renders, then there are two rows (one per kid) by seven day columns, today labelled "Vandaag", each cell holding only that kid's blocks with time, title and tag.
3. Given a kid with no blocks on a day, then that cell shows "Vrij".
4. Given "Allebei", then two task panels show, each with its kid's first name, "n / m klaar" and tiles; with 9 tasks for one kid that panel shows 7 and "+2 meer" while the other kid's panel is unaffected.
5. Given an open task in either panel, when tapped, then it shows done at once, and the card is done in the parent app after the next load; tapping again undoes; on failure the tile reverts with "Opslaan lukte niet, probeer opnieuw".
6. Given the kids' rows and panels, then each is identified by name and by a non-colour cue (line style and pattern); in a greyscale screenshot the two are still distinguishable.
7. Given the switch, when "Loui", "Edial" or "Allebei" is chosen, then the view changes and the choice is restored after reload.
8. Given "<", ">", "Vandaag", then both rows and both panels move together within -4/+8 weeks; given 5 minutes idle, the wall returns to the current week and the saved choice.
9. Given 1024x768 and 1180x820, then the page has no horizontal scroll; with 7 blocks in a cell or 7 tiles per kid, the page itself does not scroll, only the task panels do.
10. Given a family with one kid, then "Allebei" is not offered; given a saved kid id that is gone, the wall falls back to "Allebei".
11. Given the wall token, then no response contains more than the same data as two single-kid reads (no notes, owners, parent or kid-less cards); all existing guard tests (HC-37 AC 9-10) still pass.
12. Given the Meer > Wandscherm screen and the Saturday mail and print, then they behave exactly as before.
13. Controls stay at least 44px; text is set as text, never markup.

## UX / behaviour notes
Offline and error states as in HC-37 ("Offline, laatste gegevens getoond", "Deze link werkt niet meer"). If one of two requests fails, show the other kid's data and a notice on the failed row, not a blank wall.

## Risks and assumptions
Riskiest: it will not fit legibly on the iPad (seven columns x two rows x several blocks + two panels). Test early with a realistic week at 1024x768 (the compact-block rule is the fallback). Assumption: Dan wants "Allebei" as default; wrong kid ticked is already accepted (siblings may tick each other's, undo plus log).

## Effort and sequencing
S-M. Depends on HC-37 landing (read model, tick route, switch). Single slice: switch plus both-kids grid plus panels, then a fit check on both sizes.

## Open questions (Dan)
1. ~~Default view on a fresh tablet: "Allebei" (recommended) or the first kid?~~ Answered: "Allebei" (see Answered below).
2. If a third kid ever joins: leave as out of scope, and the wall shows the first two together (recommended)?

## Answered (2026-11-30, Dan in chat: "4 allebei")
- Default on a tablet without a saved choice: "Allebei". Approval of the PRD as a whole still to be confirmed by Dan (asked).

