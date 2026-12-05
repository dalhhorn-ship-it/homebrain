# PRD: Wallboard "Allebei" + Meer "Mijn week" (one wall view for tablet and parent app)

> Status: approved 2026-11-30 by Dan (revision 2) · Owner: product-manager · Backlog: HC-40
> Revision 2 folds in Dan's request of 2026-11-30 (parent-app section, link, single A4 print). One approval covers parts A and B.

## Problem
Dan: "creer ok een wallboard voor alle kids (max 2)" (wireframe "WEEKOVERZICHT — 2 KINDEREN"), and later: "het wandscherm kan een hoop dingen vervangen, heb dit als standaard view klaar staan en vervang daarmee: Week van loui, week van edial. Zorg gewoon dat je op 1 of 2 kids kan filteren voor die view. Sta op die pagina toe om de link te genereren of te printen als single a4 pdf".
Today the wall (HC-37, docs/specs/wallboard-my-week.md, ADR 0016) shows one kid at a time. In the parent app the same information lives in three places: Meer > Week van Loui, Meer > Week van Edial (a plain day list) and Meer > Wandscherm (the link). "Print beide" gives two A4 pages. One view should serve all of it.

## Goal and success measure
Serves GOAL outcome "For Loui" and criterion 7 (Edial): both kids' weeks readable on the one wall, and the same view is the parent's week screen. Success: after 2 weeks Dan leaves the tablet on "Allebei", no wrong-kid tick is reported, and Dan no longer opens the old kid-week screens (he prints "Allebei" on one A4).

## User stories
- As a parent, I want both kids' weeks on one screen so that I see clashes and who is where.
- As a kid, I want my row and my tasks easy to find so that I tick the right ones.
- As a parent, I want one place in the app to see the week, filter on one or both kids, make the wall link and print one A4.

## Scope
Built on HC-37 (week read model, tick route, navigation, idle return). Dutch UI.

### Part A: tablet wall, "Allebei"
iPad landscape, as in revision 1.
1. **Kid switch** gets a third choice "Allebei" beside the kid names. Saved on the device (`wall.kid`). **Default "Allebei"** on a device with no saved choice (Dan: answered).
2. **"Allebei" view** (the wireframe): header with week label, "<", "Vandaag", ">" and the switch; a grid with one row per kid and seven day columns (today marked "Vandaag"); blocks show time range, title, tag in words; an empty cell shows "Vrij". Below, two task panels side by side, each with kid name, "n / m klaar", progress and tick tiles, max 7 and "+N meer" per kid. Ticking and undo as in HC-37.
3. **Telling kids apart** by first-name label on every row and panel plus a second cue (solid vs dashed border and a pattern on the second kid), never colour alone. No ages.
4. **Fit:** no horizontal scroll at 1024x768 and 1180x820. If height runs out, header and grid stay and the task panels scroll inside themselves; blocks may compact to one line first.
5. **Edge cases:** one kid: no "Allebei", single view only. More than two kids: "Allebei" shows the first two by name, the switch lists the others singly. Saved kid that no longer exists: fall back to "Allebei".
6. **Data:** one request per kid or one combined response: architect's call. The wall token's read scope does not widen (same fields, kids, -4..+8 weeks).

### Part B: parent app, Meer > "Mijn week"
7. **One Meer section "Mijn week"** (replaces "Week van Loui", "Week van Edial" and "Wandscherm"; at the place of Week van Loui in the Meer list). It shows the same view as the wall (same layout, same read model, same "Allebei" grid and task panels), **standard on "Allebei"**.
8. **Kid filter** "Loui | Edial | Allebei" (1 or 2 kids). With one kid the single-kid view; with Allebei the grid. Saved in the app on this device; the old `?kid=` link still selects that kid.
9. **Week navigation** "<", "Vandaag", ">" within -4/+8 weeks, replacing the week date picker.
10. **Read-only in the parent app** (recommended, see question 1): tasks show done or open, no tick tiles. Ticking stays on the wall; parents manage the cards in Taken/Controleren as today.
11. **Wall link on the same page**, below the view, with exactly today's behaviour and strings: "Link maken" / "Nieuwe link maken", "Link kopiëren", "Link intrekken" (with confirm), link shown once. Plus the list "Laatste vinkjes op het wandscherm" moves here unchanged. Text now says the wall shows Loui, Edial or Allebei.
12. **"Afdrukken (A4)" button** opens the print page for the chosen filter and week: one kid or both on **one single A4 landscape page** (today "Print beide" = two pages). "Print beide" and "Week afdrukken" are replaced by this one button. The print page keeps opening the browser print dialog by itself; "PDF" = choose "Opslaan als PDF" there (no server-side PDF, no new dependency). Print is black and white with text cues, tasks per kid capped (7, then "+N meer") so both fit.
13. **What disappears:** the three old Meer sections; the plain day list with icons and "Niets bijzonders"; the "Binnenkort" block; the "Schema" shortcut button in the kid week; the week date picker (replaced by "<" ">" "Vandaag"). Nothing else changes: Schema stays its own Meer section, the Saturday mail and its "Print in de app" link (kid=both) stay and now land on the one-page print.
14. **Kept deliberately:** the wall link create/copy/revoke and the tick log (moved), the single-kid print (one A4), the print route URL and its parent-only access.

## Non-goals
Per-kid colour as only cue; ages; drag and drop; editing or adding from this view; ticking in the parent app (question 1); more than two kids side by side; phone-specific redesign of the grid (on a phone the view scrolls inside its section or stacks the kid rows: architect's call within AC 15); server-made PDF files; a new Binnenkort on the wall (question 2); changes to the Saturday mail content.

## Acceptance criteria
Part A (tablet)
1. Given two kids and no saved choice, when the wall loads, then "Allebei" is selected and shows both kids.
2. Given "Allebei", then two rows (one per kid) by seven day columns, today "Vandaag", each cell only that kid's blocks with time, title and tag; a cell without blocks shows "Vrij".
3. Given "Allebei", then two task panels each with first name, "n / m klaar" and tiles; with 9 tasks for one kid that panel shows 7 and "+2 meer", the other is unaffected.
4. Given an open task in either panel on the wall, when tapped, then it shows done at once and the card is done in the parent app after the next load; tapping again undoes; on failure it reverts with "Opslaan lukte niet, probeer opnieuw".
5. Given rows and panels, then each is identified by name and by a non-colour cue; in greyscale the two are distinguishable.
6. Given the switch, when "Loui", "Edial" or "Allebei" is chosen, then the view changes and the choice is restored after reload.
7. Given "<", ">", "Vandaag", then rows and panels move together within -4/+8 weeks; after 5 minutes idle the wall returns to the current week and the saved choice.
8. Given 1024x768 and 1180x820, then no horizontal scroll; with 7 blocks in a cell or 7 tiles per kid, only the task panels scroll, not the page.
9. Given one kid, "Allebei" is not offered; given a saved kid id that is gone, the wall falls back to "Allebei".
10. Given the wall token, no response contains more than the same data as two single-kid reads (no notes, owners, parent or kid-less cards); all HC-37 guard tests (AC 9-10) still pass.
11. Controls are at least 44px; text is set as text, never markup.

Part B (parent app)
12. Given a signed-in parent, when Meer is opened, then it lists "Mijn week" and no longer "Week van Loui", "Week van Edial" or "Wandscherm".
13. Given Meer > Mijn week with no saved filter, then "Allebei" is selected and the view equals the wall's "Allebei" view for the same week; given the filter Loui or Edial, then only that kid's week shows; given `?kid=Edial`, then Edial is preselected.
14. Given "<", ">", "Vandaag", then the week moves within -4/+8 weeks and there is no date picker.
15. Given a parent-app view, then the tasks show done or open and cannot be ticked; at 390px width the page has no horizontal scroll of the page itself.
   **Amended 2026-12-05 (HC-63, Dan: "Zorg dat ik taken hier kan aftikken!", approved "Ok ga door"):** on a phone (<744 px) the parent app's Mijn week lets a parent tick and untick a task in "Taken deze week" (44 px checkbox, role checkbox, POST /views/cards/:id/tick; optimistic, reverts on a failed save); tablet/laptop parent view stays read-only; the wall is unchanged. No horizontal scroll still holds.
16. Given no active link, when "Link maken" is used, then the link is shown once with "Link kopiëren"; given an active link, "Link intrekken" asks confirmation and then the wall shows "Deze link werkt niet meer"; "Laatste vinkjes op het wandscherm" shows the last 20 ticks on this same page.
17. Given filter "Allebei" and a week with 7 blocks in a cell and 9 tasks for one kid, when "Afdrukken (A4)" is pressed, then one print tab opens with exactly one A4 landscape page containing both kids and the print dialog opens; with filter Loui or Edial it is one page for that kid.
18. Given the print page, then it is readable in black and white (kid name plus a line-style cue), shows "+N meer" beyond 7 tasks per kid, and is reachable only with a parent session (the wall token still gets 401 there, as today).
19. Given the Saturday mail, then its content is unchanged and its "Print in de app" link opens the one-page "Allebei" print.
20. Given the old screens, then the "Binnenkort" block, "Schema" button and week date picker are gone and Meer > Schema still works.

## UX / behaviour notes
Offline and error states as in HC-37 ("Offline, laatste gegevens getoond", "Deze link werkt niet meer"). If one of two reads fails, show the other kid's data and a notice on the failed row. Existing acceptance tests that find the Meer menu through the button "Week van Loui" must be re-pointed to "Mijn week" in the same change.

## Risks and assumptions
- Riskiest: the grid does not fit legibly on the iPad, and both kids do not fit one A4 landscape with legible type (seven days x two kids x blocks + two task lists). Test both early with a realistic full week; fallbacks are one-line blocks (screen) and the +N meer cap and smaller type (print).
- Assumption: Dan wants "Allebei" as default (answered). Wrong kid ticked is already accepted (undo plus log).
- Assumption: "PDF" means "Opslaan als PDF" in the browser print dialog; no PDF file is generated on the server.
- Reusing the wall's view in the app must not give the wall token any app-zone access (ADR 0016 boundary): the app view reads through the parent session. Architect's call how.

## Effort and sequencing
M-L overall, two slices: (1) Part A, tablet "Allebei" with fit check; (2) Part B, Meer "Mijn week" with filter, link and tick log moved, then single-page print. Depends on HC-37. Slice 2 can ship before slice 1 if Dan wants the print sooner, since the app view can show both kids on its own.

## Answered (2026-11-30, Dan in chat)
- "4 allebei": default on a tablet without a saved choice is "Allebei".
- Request to replace Week van Loui / Week van Edial by this view, with filter on 1 or 2 kids, link and single-A4 print on that page (folded in as Part B). 
- Dan 2026-11-30 "ok ja op alle drie de vragen akkoord": PRD approved; parent view read-only (yes); drop "Binnenkort" (yes); third kid out of scope, "Allebei" shows the first two (yes).
- Dan 2026-11-30 "ok ja 1-3": AC 18 corrected from 404 to 401 for the wall token on the print page (matches ADR 0016 and HC-37 tests); re-point 18 old test ids to "Mijn week" and retire 3 superseded ids (kalender-polish c63, wallboard-my-week print c17, slice1.schema c6), per tests/acceptance/wallboard-both-kids/SUPERSEDED.md.
- Dan 2026-11-30 "ok overslaan, ga door": second reading of the HC-40 acceptance tests skipped (reference null); reviewer + real-browser test serve as the independent check.
