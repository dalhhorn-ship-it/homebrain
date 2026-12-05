# PRD: Mobile cockpit and Day a Week School (DWS)

> Status: approved · 2026-12-05 · by user in chat ("hij gaat enkel op dinsdagen, plan is goedgekeurd. DWS begint 08:45 tot 14:45 3 ja 4 ok 5 ok") · Owner: product-manager · Backlog: HC-57..HC-61. Design: docs/design/mobile-cockpit/design.md

## Problem
Dan asked on 2026-12-05 for five things. (1) Loui goes to "Day a Week School" (DWS) on set days in 2027 instead of his own school, and the family forgets. (2) Overzicht on the phone is a 14-day agenda where half the rows are recurring BSO lines; "what needs me today?" has no answer. (3) The Menu pill floats at the bottom and covers the last row. (4) Mijn week on the phone is the wall's 7-column grid, cut off and sideways-scrolling. (5) "Markeer als goedgekeurd" is noise on every calendar row, and nothing can be removed from a phone.

## Goal and success measure
Parent OS is usable one-handed on a phone and shows the one-off school change that is easiest to forget. Success: Dan opens Overzicht and sees today, tomorrow and what needs him without scrolling past recurring rows; every 2027 DWS date for Loui is visible in Overzicht, Kalender, Mijn week and the Schema list in a distinct colour; the approval button is gone; a task or date can be removed with one swipe plus one tap and undone. (Trace: GOAL.md outcome "family does not miss school changes" and phone-first use; builder to confirm exact wording of the GOAL line.)

## Users and user stories
- As Dan or Edial's other parent, I want Loui's DWS days to replace his own school on those days, in a different colour, so nobody sends him to the wrong school.
- As a parent, I want Overzicht to open on today and "needs me" so I can act in seconds.
- As a phone user, I want the menu in the top bar and Mijn week to scroll top to bottom.
- As a parent, I want to swipe away a wrong item or tick a task, with undo.

## Scope
Phone = viewport under 744 px. Tablet, laptop, print and wall are unchanged unless a criterion says otherwise.
Slices (proposed build order, sizes):
1. **HC-57 (S)** Remove the approval button (all sizes) and move the hamburger to the top bar (area B, D-remove).
2. **HC-58 (M)** Mijn week vertical day-by-day list on phone (area C).
3. **HC-59 (M)** DWS dates + colour + Schema list (area E; data model below).
4. **HC-60 (L)** Overzicht cockpit on phone (area A).
5. **HC-61 (L)** Swipe + soft delete + undo + detail-sheet fallback (area D). Can be split in 61a tasks (Klaar/Verwijderen, no new server route) and 61b dates (new soft-delete route).

DWS data (2027, from the slide "Lesrooster DWS 2027"; all verified as the right weekday):
- Tuesday: Jan 12,19,26; Feb 2,9,16; Mar 2,9,16,30; Apr 6,20; May 11,18,25; Jun 1,15,22,29.
- Thursday: Jan 14,21,28; Feb 4,11,18; Mar 4,11,18; Apr 1,8,15; May 13,20,27; Jun 3,17,24; Jul 1.
"Loui's DWS day(s)" (D) = **Tuesdays only** (Dan, 2026-12-05). Only the Tuesday dates are created for Loui; the Thursday list is for reference only. Hours: **08:45-14:45** local time (Europe/Amsterdam), each date a timed Date, not all-day.

DWS data model (decision, for the architect to confirm): one Date per day, new kind `dws`, kid = loui, 08:45-14:45, quiet like holidays (no invites, no attendees; same treatment as commit 248f13f for holiday). Loui's recurring "School" block on those dates is hidden in Schema and Mijn week (replaced, not doubled). Needs a DB migration for the new kind: other sessions also pick migration numbers, so the builder takes the next free number at build time (check origin/main right before committing) and renumbers on conflict. Alternative in the design (kind `event` plus title match) needs no migration but ties quiet behaviour to a title; rejected here because "quiet" should key on kind. Built (HC-59): migration 0031 rebuilds `dates` to allow the kind; `dws` is stored and shown but kept out of `DATE_KINDS` (mail, plan and Instellingen keep the seven user kinds; `STORED_DATE_KINDS` adds it). The 19 Tuesdays load through the registered job `dws-import` (src/features/dws, data/dws/dws-2027.json; add-only, runs from the cron), not a migration insert, so a fresh database or test starts without Dates. `createDate` maps any "Day a Week School"/"DWS" titled event to the one canonical Loui `dws` Date (so mail and imports merge instead of doubling). `DateView` gained the stored `start`. Teal tokens `--dws`, `--dws-soft`, `--on-dws` are added to tokens.json and built into public/tokens.css (day and night values per the design).

## Non-goals
- Print and wall layout changes (print only shows the word "DWS" in a bordered box, no colour).
- Tablet/laptop redesign; pointer behaviour on tablet/laptop unchanged.
- Removing server routes `/dates/:id/approve` and `unapprove`; mail still sets approval.
- Swipe on review/proposal rows; DWS for other kids or schools.

## Amendment to HC-53 (docs/specs/bso-approval-in-agenda.md)
Reversed: scope item 5 (manual "Markeer als goedgekeurd" / "Goedkeuring weghalen" action) and acceptance criterion 9 (the manual action and undo in the UI). Unchanged: criteria 1-8, the "Goedgekeurd" pill from mail, and criterion 5 (a manually confirmed Date shows "Bevestigd"). Dates already approved by the manual button keep their approved moment and pill.

## Acceptance criteria
Slice 1 (HC-57)
1. Given any Date row in Kalender, Overzicht or Mijn week at any width, when rendered, then no "Markeer als goedgekeurd" or "Goedkeuring weghalen" control exists; a Date with `approvedAt` still shows "Goedgekeurd" and "Voorstel"/"Bevestigd" pills as before.
2. Given a phone, when any tab is open, then the top bar shows left to right: hamburger (44x44, `aria-label="Menu"`, `aria-expanded`, `aria-controls`), the section name, search (44x44), "+ Plan" (44 px high), and nothing is fixed at the bottom.
3. Given the hamburger is tapped, then the panel opens under the top bar, focus moves to the current row (`aria-current="page"`), Escape/Back/outside tap close it and focus returns to the hamburger; existing phone-nav criteria 15-17 still pass.

Slice 2 (HC-58)
4. Given a phone of 360 px width, when Mijn week opens, then there is no horizontal scroll and Monday to Sunday show as day cards in order, today expanded and scrolled into view, with "Vandaag" pill.
5. Given a day with items, then each kid has a block (`KidTag`) and rows show time/part of day, a wrapping title, and a text type label (SCHOOL, BSO, SPORT, TOETS, MEENEMEN); "meenemen" rows come last.
6. Given an empty weekend day, then it shows one line "Niets gepland"; a free day on a holiday shows "Vrij" plus the holiday name.
7. Given the page bottom, then "Taken deze week" follows Sunday and "Afdrukken (A4)" is a small text button at the very end; tablet/laptop/print/wall render as before.

Slice 3 (HC-59)
8. Given the 2027 data is loaded, then Loui has exactly the 19 Tuesday dates of the slide, each 08:45-14:45, no Thursday dates, nothing for Edial, and no date outside the slide.
9. Given a DWS date, when Kalender or Overzicht shows it, then the row has a 4 px teal stripe, a "DWS" pill with flag icon, title "Day a Week School" and the Loui `KidTag`; the month grid marks the day with the teal dot and `aria-label` "DWS". Contrast: `--dws` text on its soft background at least 4.5:1, day and night.
10. Given a DWS date, when Mijn week or Schema shows that day for Loui, then his usual "School" row is not shown and the DWS row replaces it, with soft teal background and label "DWS"; for Edial nothing changes. In print the row reads "DWS" in a bordered box.
11. Given the Schema tab "Alle afspraken" list (src/features/schedule/ui/index.tsx), then all DWS dates for 2027 appear there (past ones hidden or dimmed, as for other one-offs), grouped under "Op andere dagen naar DWS" as one chip per date.
12. Given a DWS date is created, then no invite or attendee is sent or stored (as for holiday).
13. Given a school-calendar import or mail run, when it touches the same day, then the DWS date is not overwritten or duplicated.

Slice 4 (HC-60)
14. Given a phone, when Overzicht opens, then blocks appear in this order: Vandaag (always shown; "Niets gepland vandaag." when empty), Morgen (hidden if empty, max 5 rows plus link to Kalender), Jouw aandacht, Mijn taken (first 4 plus "Alle taken (n)"), Schoolnieuws (collapsed), Komende afspraken.
15. Given recurring Schema rows (`id` starts `schedule:`), then they show as one compact line per kid in Vandaag only and never in Komende afspraken.
16. Given 2 overdue tasks, 1 proposal awaiting review and 3 unassigned cards, then Jouw aandacht shows exactly those three rows, each a 48 px button opening Controleren / Taken / Taken tab "Niet toegewezen"; with none, it shows "Alles onder controle."
17. Given a test within 7 days (a `kind` test Date or `card.testDay`), then "Toets over n dag(en): title" shows, max 2 per kid.
18. Given a phone, then the range switcher, the sub-bar review button and the "Mijn taken ↓" jump button are gone from Overzicht (see open question 6); tablet/laptop Overzicht is unchanged.
19. Given loading, error or offline, then 3 skeleton cards, "Kon het overzicht niet laden." with "Opnieuw proberen", and the last data with the existing stale notice respectively.

Slice 5 (HC-61)
20. Given a phone with touch, when a row is swiped left past 96 px (or flicked), then a red 96 px "Verwijderen" action is revealed; it deletes only on tap, never from the swipe alone; opening one row closes another; vertical scroll wins when more than 30 degrees off horizontal.
21. Given a task row swiped right, then "Klaar" shows; past 55% of the width it commits at once; done rows offer "Terug naar open". Date rows have no right swipe.
22. Given Verwijderen or Klaar, then the row leaves the list and a toast (`role="status"`, 8 s, stays while focused) shows "'title' verwijderd" or "'title' afgevinkt" with a 44 px "Ongedaan maken" that restores the row in place and the previous status.
23. Given a deleted Date, then it is a soft delete (hidden everywhere, not recreated by a later mail with the same content) and a refresh keeps it hidden.
24. Given Schema rows, holidays and study days from the school import, multi-day items and `proposed` rows, then they cannot be swiped or deleted. DWS dates are deletable (see open question 3 for mail-sourced dates).
25. Given a non-touch user or a screen reader, when a row is tapped or long-pressed (500 ms) or focused and Enter pressed, then a detail sheet opens with 44 px "Verwijderen" (and "Klaar" for tasks) and the same toast; Delete key on a focused row removes it; with `prefers-reduced-motion` actions appear without animation.

## UX / behaviour notes
Touch targets at least 44x44 px. Colour never alone (text tag plus icon). Copy in Dutch as in the design (sections A-E). Night mode values for teal per the design.

## Risks and assumptions
- Loui's DWS day (Tuesday) and hours (08:45-14:45) answered by Dan 2026-12-05.
- Swipe on touch browsers conflicts with scroll and back-swipe; test on a real phone, keep the detail-sheet fallback.
- A new Date kind touches views, import and migrations; migration number collisions with parallel sessions.
- Assumption: DWS replaces Loui's school fully on those days.
- Assumption: no new Overview data needed for slice 4.

## Effort and sequencing
S + M + M + L + L. Slice 1 first (quick win, removes noise); slice 3 before 2 if Dan prefers the DWS value earlier, since it only needs the answers to questions 1-2. Slice 5b needs a new server route and a Card soft-delete equivalent. Swimlane: value.

## Open questions (answered 2026-12-05)
Answers: 1 Tuesdays only; 2 08:45-14:45; 3 yes; 4 tasks only; 5 yes; 6 not answered separately, taken as approved with the plan (teal), change later if Dan asks.

1. Which DWS group does Loui attend: Tuesdays, Thursdays or both? Recommend: Dan checks the slide for Loui's group; we create only that group's dates.
2. DWS hours? Recommend: all-day now; add hours when Dan has them.
3. May a Date that came by mail be swiped away? Recommend: yes, soft delete, and the app remembers it so a later mail does not bring it back.
4. Should "Klaar" swipe exist for tests and deadlines? Recommend: no, tasks only.
5. Hide the range switcher on phone Overzicht (Kalender keeps it)? Recommend: yes.
6. Is teal for DWS OK next to Loui's purple? Recommend: yes.

## Chat summary (paste)
1. PRD for the mobile cockpit and Loui's DWS dates: docs/specs/mobile-cockpit-dws.md (draft, 5 slices, HC-57..HC-61).
2. Order: remove approval button + hamburger on top (S), Mijn week vertical (M), DWS dates/teal/Schema list (M), Overzicht cockpit (L), swipe + undo (L).
3. The approval button removal reverses HC-53 scope item 5 and criterion 9; mail approval stays.
4. DWS is a new quiet Date kind `dws` for Loui (needs a migration; number picked at build time) and replaces his School row on those days.
5. Need from you: which DWS day(s) Loui has (Tue, Thu or both) and the school hours.
6. Also answer: swipe-delete on mail dates (rec: yes), Klaar swipe tasks only, hide range switcher on phone Overzicht, teal OK. Approve to start with slice 1.
