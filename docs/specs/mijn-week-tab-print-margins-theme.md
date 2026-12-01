# PRD: Mijn week top tab, print margins, light/dark theme

> Status: approved · 2026-12-01 · by user in chat ("ok", incl. the recommended answers) · Owner: product-manager · Backlog: HC-48 (Mijn week top tab), HC-49 (print margins), HC-50 (theme choice)

## Problem
Dan asked on 2026-12-01: "Stop Mijn week in top menu! Voeg marges toe voor print / pdf versie. Creëer ook een light stand vs dark stand in het thema menu."
1. Mijn week is buried under Meer (HC-40 moved it there); a parent opens it several times a week and needs two taps.
2. The A4 print/PDF of Mijn week looks edge to edge to Dan. The renderer (src/features/my-week/domain/print.ts) already declares `@page{size:A4 landscape;margin:10mm}` and a fixed `.kid`/`.sheet` height of 188mm, so the cause is unverified: the print dialog set to "Margins: none", the PDF viewer, or content that overflows the 190mm printable height and fills the bottom unevenly. Dan also sees an empty bottom area (the "both" sheet uses fixed row heights that add up to less than the page).
3. There is no theme menu. public/index.html is hard-coded `data-theme="night"`; tokens.css already has a complete `day` palette (used by the wall and tested against src/ui/tokens.ts), so light mode is a wiring job, not a design job.

## Goal and success measure
Faster access to the weekly overview for parents, a print that looks like a document, and a screen that is comfortable in daylight. Measure: Mijn week reachable in one tap on tablet/laptop; Dan's next print has visible equal margins and no empty strip; theme choice survives a reload. Traces to GOAL.md parent-usability outcomes (confirm exact line at approval).

## Users and user stories
- As a parent, I want Mijn week as a top tab so that I open it in one tap.
- As a parent, I want a printed week with clean margins that fills the page so that it hangs well on the fridge.
- As a parent, I want a Licht / Donker / Systeem choice so that the app suits my room and device.

## Scope
Slice order (value ÷ effort, riskiest first): HC-49 print (S, root cause unknown), HC-50 theme (M), HC-48 tab (S).
- HC-48: new top tab "Mijn week" placed right after Overzicht (recommended; it is the "what happens this week" view). Same view as today: kid filter Edial/Loui/Allebei, week navigation, Afdrukken (A4). Meer keeps the Wandscherm link card and tick log; Meer > Mijn week is renamed "Wandscherm". Phone: appears in the hamburger Menu in the same position.
- HC-49: print page margins of at least 10 mm on all sides; the grid and task panels share the remaining height so the sheet fills one A4 landscape page, for single-kid and "Allebei" output.
- HC-50: Instellingen gets a "Thema" control: Systeem (default), Licht, Donker. Stored per device, applied immediately (no reload), no flash of the wrong theme on load.

## Non-goals
- No new palettes or colour redesign: reuse the existing `night`/`day` tokens.
- No per-user (server-side) theme, no scheduled/auto-by-time theme.
- No change to the wall's own day/night behaviour, the Saturday mail or digest styling.
- No change to what Mijn week shows, nor to the Wandscherm link/tick log features.
- Print stays black on white regardless of theme.

## Acceptance criteria
1. Given a parent on tablet or laptop, when the app loads, then the top tabs read Overzicht, Mijn week, Kalender, Schema, Toetsen, Taken, Schoolnieuws, Things to do, Meer, in that order.
2. Given the Mijn week tab, when opened, then it shows the kid filter (Edial, Loui, Allebei), week navigation and Afdrukken (A4), and its content equals what Meer > Mijn week showed before.
3. Given the filter or week is changed on the tab, when the page reloads, then the same filter is restored (existing per-device behaviour is kept).
4. Given Meer, when opened, then it holds the Wandscherm link card and tick log, and no duplicate week view.
5. Given the phone layout, when the Menu is opened, then "Mijn week" is listed and opens the same view.
6. Given the print page for one kid and for "both", when its CSS is read, then it contains `@page` with `size:A4 landscape` and a margin of at least 10mm on every side.
7. Given the print page, when rendered to PDF at A4 landscape with default margins, then it is exactly one page and the content block (header, grid, tasks) ends within 10 mm of the bottom margin line (no empty strip larger than 10 mm), for 0, 7 and 12 blocks per day and for 0 and 7 tasks.
8. Given the print page opened in Safari/Chrome print preview with default settings, then a white margin of at least 10 mm is visible on all four sides, and no text is cut off.
9. Given Instellingen, when opened, then a "Thema" control offers Systeem, Licht and Donker, with Systeem selected on a fresh device.
10. Given Licht is chosen, when tapped, then the whole app switches to the `day` palette immediately and stays after reload; the same for Donker with `night`.
11. Given Systeem and the device is set to dark (or light), when the app loads, then it follows the device and follows a later device change without reload.
12. Given any theme, when the page first paints, then there is no visible flash of the other theme.
13. Given both themes, when body text, muted text, buttons, focus rings and status colours are checked, then text contrast is at least 4.5:1 and UI component contrast at least 3:1 (checked on Overzicht, Mijn week, Meer, a modal).
14. Given the theme choice, when changed, then the browser `theme-color` meta follows the active theme.
15. Given the print and the wall, when the theme is Licht or Donker, then print output and the wall are unchanged.

## UX / behaviour notes
- Theme control is a segmented 3-way switch with 44 px touch targets, labelled in Dutch (Systeem, Licht, Donker).
- With 9 top tabs on a 744 px tablet the bar may overflow; the existing HC-35 behaviour (tabs scroll or collapse to the phone menu) applies and must not break at 744/768/1024 px.
- If the print margin problem was only the browser's "Margins: none" setting, the page cannot force it; then the fix is a visible note on the print page bar ("Kies Marges: Standaard") plus the equal-height layout.

## Risks and assumptions
- Riskiest: the cause of "edge to edge" is not in the CSS (it already has 10 mm). First step of HC-49 is to reproduce in Chrome and Safari/iPad print preview. Assumption: a fixed 188 mm height plus Safari's own margins pushes content to the edge; solution is a height derived from the page, not a constant.
- The `day` palette was built for the wall; some app components (tint, holiday/study backgrounds in app.css) may miss contrast in light. Covered by criterion 13.
- Nine tabs may crowd the bar on small tablets.

## Effort and sequencing
S + M + S. Independent slices, value lane. Order: HC-49, HC-50, HC-48. No new ADR expected for the tab or print; a short ADR for theme storage and the no-flash approach (architect decides).

## Open questions
1. Tab position: right after Overzicht (recommended) or after Schema?
2. Rename Meer > "Mijn week" to "Wandscherm" (recommended), or keep the name?
3. Default theme Systeem (recommended) versus keeping Donker as today?
4. Should the print page respect the margin even if the viewer sets "none" (not possible), or is the on-page hint enough (recommended)?
