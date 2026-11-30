# UX review, 2026-11-30 — Improvements 5-8

> Part of [the UX review brief](ux-review-2026-11-30.md) (verdict, what works, PM instructions, not tested). Split to stay within the doc budget.

## 5. Loui's week does not show what to practise this week, and wall mode cannot be set up from the app — Major

- **Journey / screen:** 6, Meer → Loui's week → "Print week"; wall page. `390-meer-louisweek.png`, `390-loui-print-screen.png`, `a4-loui-print-week-7dec.png`, `1024-wall.png`.
- **Today (observed):**
  - For the week of 30 nov the page shows only "Woensdag 2 dec — Studiedag". Loui has "Breuken oefenen: blad 1" (wo 2 dec) and "blad 2" (vr 4 dec) that week, but they are absent. They appear instead on next week's page, all listed under the test day (di 8 dec), by which time the practice dates have passed. Practice moments are also listed out of date order there.
  - The page stops at Friday, so a practice moment on Sunday is on no day.
  - The print page is unformatted black text with empty days as bare headings; it opens in a new browser tab with no print or back control.
  - There is no control anywhere in the app to create, show or revoke the wall link. The wall page itself works when opened with a link created by hand: large type, next five dates. It lists no tests.
- **Proposed outcome:** Loui's printed page answers "what do I do each day this week": practice moments sit on the day they are planned, tests on the day they happen, and a parent can put the wall screen on a tablet without help.
- **Acceptance criteria:**
  - A practice moment due on a day in the printed week appears under that day with a tick box, even when its test is in a later week.
  - A test in the printed week appears on its own day; its practice moments are not repeated there.
  - Items planned on Saturday or Sunday are visible on the page.
  - The print page has a visible "Afdrukken" action and fits one A4 page for a normal week.
  - From Meer a parent can create a wall link (choosing "Hele gezin" or "Alleen Loui"), see or copy it, and revoke it.
- **Effort:** M (week page) + S (wall link controls). The wall part depends on the open GOAL.md question about the tablet and its location.

## 6. On a phone, my tasks are buried under the agenda, and agenda items are dead ends — Major

- **Journey / screen:** 1 and 3, Overzicht. `360-overzicht.png`, `390-overzicht-scroll-2.png`, `390-overzicht-niet-toegewezen.png`.
- **Today (observed):** With eleven agenda items in the two-week range, "Mijn taken" starts about 1,200 px down; at 360x640 the first screen shows four agenda items and nothing else. Each agenda card is about 100 px tall on a phone because the status chips wrap to their own line. In the task rows the due date wraps mid-date ("wo" / "2 dec"). Agenda cards cannot be tapped: a "Voorstel" cannot be confirmed from where the parent sees it, and no detail (source, notes) can be opened. Unassigned tasks are behind a second tab ("Niet toegewezen (6)").
- **Proposed outcome:** Opening the app on a phone answers "what do I have to do, and what is coming" in the first screen, and anything marked "Voorstel" can be dealt with from where it is shown.
- **Acceptance criteria:**
  - At 360x640 with the demo data, the first viewport of Overzicht shows at least the next three dates *and* the count or first row of my open tasks.
  - A phone agenda row is at most 72 px tall for a one-line title.
  - A task's due date never breaks across lines.
  - Tapping an agenda item with status "Voorstel" leads to that proposal in Controleren (or offers accept/discard in place).
- **Effort:** M. Depends on improvement 3 for the proposal target.

## 7. Actions take effect silently and cannot be undone — Major

- **Journey / screen:** 3 and 5; Overzicht task pane, Taken list, + Plan, inline "Nieuwe taak". `390-overzicht-after-avatar-tap.png`.
- **Today (observed):**
  - Tapping the round "D" next to a task hands it to the partner immediately. The row disappears from "Mijn taken"; nothing says what happened. The button shows only an initial, it sits directly beside the tick box, and both are under 44 px (32 and 36 px).
  - Ticking a task removes the row with no undo; getting it back means finding it under "Klaar" in Taken.
  - Saving in + Plan closes the sheet with no confirmation of what was created (a date plus, for a birthday, two tasks). For a birthday today the prep tasks were created already overdue ("vr 27 nov", "zo 29 nov") and nothing marks them as late.
  - In the board's "Nieuwe taak" field, typing a title and tapping anywhere else discards the text.
- **Proposed outcome:** After any change the parent sees in plain words what happened and can take it back with one tap.
- **Acceptance criteria:**
  - Reassigning, ticking, discarding and saving a plan each show a short confirmation ("Gegeven aan Partner", "Klaar", "Verjaardag oma Riet gepland, 2 taken gemaakt") with "Ongedaan maken" for at least 5 seconds.
  - Reassigning a task never happens on a single tap of an unlabelled control: the control either names the action or asks who.
  - Text typed into "Nieuwe taak" is kept or saved when focus leaves the field.
  - Tasks past their due date are visibly marked as late wherever they are listed.
- **Effort:** M. No dependency.

## 8. A dropped connection looks like being logged out, and every tab switch starts from blank — Major

- **Journey / screen:** all; app start, tab switches, Toetsen ticks. `390-offline-reload.png`, `390-offline-taken.png`, `390-slow-tab-loading.png`.
- **Today (observed):**
  - Offline, reloading the app shows the login screen ("Log in om het weekoverzicht van het gezin te zien." / "Inloggen"), although the session is still valid.
  - Offline, switching to another tab shows "Laden..." indefinitely under the error banner; nothing previously loaded is shown.
  - Online with 400 ms latency, every tab switch blanks to "Laden..." for about 0.6 s, including tabs visited seconds earlier.
  - In Toetsen a tick shows no change for about 1 s at 400 ms latency, and offline it fails with no message of its own.
  - With a sheet open, the browser Back action leaves the app instead of closing the sheet; the app also always reopens on Overzicht.
  - *(Inference)* In production "Inloggen" points at the app itself, so an offline parent would loop on the login screen; and in the installed app Android's Back gesture would close the app.
- **Proposed outcome:** A parent on a poor connection (school yard, train) still sees the last known week, knows it may be out of date, and is never told to log in when they are logged in.
- **Acceptance criteria:**
  - Offline, opening or reloading the app shows the last loaded Overzicht with a visible "offline, laatst bijgewerkt <tijd>" line; the login screen appears only after a real "not signed in" answer.
  - Switching to a tab that was loaded earlier in the session shows its previous content at once and refreshes in the background.
  - A tick shows its new state within 100 ms; if saving fails it reverts with a message.
  - Back closes an open sheet, drawer or Meer section before leaving the app.
- **Effort:** M. Offline storage of family data on the phone touches the privacy stance in GOAL.md; the architect and user should confirm what may be kept on the device.
