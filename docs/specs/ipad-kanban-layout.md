# PRD: iPad layout shell (top bar, sub-bar, locked panes, Overzicht split)

> Status: approved · 2026-11-29 · by mission ipad-kanban · Owner: product-manager · Backlog: M4 / HC-24

## Problem
Both parents use the app mostly on an iPad. The left sidebar (~220px), the H1 page title and short dashed empty boxes waste about a third of the screen, and panes stop halfway down. Dan's feedback (docs/reference/ipad/layout-feedback.md) asks for a Linear/Obsidian-like, dense, viewport-locked layout.

## Goal and success measure
GOAL.md: a calm weekly overview that is fast to scan on the device the family really uses. Success: on a 1180x820 viewport the Overzicht shows Agenda and tasks full-height with no page-level scroll, and no H1 or sidebar remains.

## Users and user stories
- As a parent on an iPad, I want navigation in one thin top bar so that the content gets the whole screen.
- As a parent, I want Agenda on the left and my tasks on the right so that I see "what's on" and "what I must do" together.
- As a parent, I want school news out of the way until I open it.
- As a parent on a phone, I want the app to stay usable.

## Scope
1. Remove the left sidebar and the H1 title. One top bar (44-48px): tabs left (Overzicht, Kalender, Toetsen, Taken, Meer; active tab underlined), date-range switcher, search button (⌘K), "+ Plan" far right.
2. Contextual sub-bar (36-40px) under the top bar, content per tab (Taken's is defined in ipad-kanban-board.md; other tabs show their existing filters, e.g. kid filter / layer; a tab without filters shows no sub-bar).
3. Viewport-locked shell: page does not scroll; each pane scrolls on its own.
4. Overzicht: Agenda pane left (~60%); right pane (~40%) with one merged task pane (toggle "Mijn taken (n)" / "Niet toegewezen (n)") and a collapsible "Schoolnieuws" strip/drawer.
5. Empty states: hairline 1px dividers, no dashed borders; icon, one line, inline action.
6. List rows 36-40px high with right-aligned tap targets (tick, avatar).
7. Phone (width under the existing `phone` layout breakpoint, 744px in layoutFor): single column, **fixed bottom tab bar** (thumb reach); top bar keeps only search and "+ Plan".
8. ⌘K quick-jump (minimal, working): see UX notes.

## Non-goals
Kanban content (HC-25), agenda card redesign (HC-26), dark mode, new tabs, swipe-away gestures, keyboard shortcut list, server-side search.

## Acceptance criteria
1. Given the app is signed in at 1180px width, when it renders, then there is no element with role navigation placed as a vertical sidebar and no `h1` in the signed-in shell (login screen keeps its own title).
2. Given any tab, then `nav[aria-label="Hoofdmenu"]` inside the top bar lists exactly Overzicht, Kalender, Toetsen, Taken, Meer in that order; the active one has `aria-current="page"`; clicking another tab switches content and moves `aria-current`.
3. Given the top bar, then it contains a button named "+ Plan" as its last control, and a button named "Zoeken" (title shows "⌘K") immediately before it; clicking "+ Plan" opens the existing Plan dialog.
4. Given the Overzicht or Kalender tab, then a date-range switcher is shown with "Vorige" and "Volgende" buttons and a label like "ma 23 nov - zo 6 dec"; clicking "Volgende" shifts the shown range forward by its step and updates the label (Overzicht 14 days, Kalender its existing unit). Given the Taken, Toetsen or Meer tab, then no switcher is rendered.
5. Given the shell, then the root shell element has `data-locked` (page itself does not scroll) and Agenda and task panes are separate elements each with its own scroll container (`data-pane="agenda"`, `data-pane="tasks"`).
6. Given Overzicht at tablet/laptop width, then `data-pane="agenda"` precedes `data-pane="tasks"` in the DOM and the grid template gives agenda 3fr / tasks 2fr (60/40).
7. Given the Overzicht task pane, then it shows a toggle with two buttons "Mijn taken (n)" and "Niet toegewezen (n)" where n are live counts of open cards (owner = me, owner = Unassigned); "Mijn taken" is selected by default; clicking the other swaps the list; the two lists are never shown together.
8. Given the Overzicht, then a region "Schoolnieuws (n)" is collapsed by default when n = 0 and expanded when n > 0; a button toggles it (`aria-expanded`), and the state survives tab switches in the session.
9. Given a pane with no items, then it shows an icon, exactly one line of text and an inline action button (e.g. "+ Taak toevoegen") and no element has a dashed border style.
10. Given a list row in the task pane, then its row height is 36-40px (CSS variable `--row-h` between 36 and 40) and the tick control and avatar are right-aligned buttons with a tap area of at least 32px.
11. Given width < 744px, then the tab bar is rendered as a bottom bar (`data-layout="phone"`, `data-tabbar="bottom"`), Overzicht renders as one column (agenda, then tasks, then news), and every tab stays reachable.
12. Given the user presses Cmd+K or Ctrl+K (or clicks "Zoeken"), then a dialog "Zoeken" opens with a focused text input; typing filters matching dates (by title) and open tasks (by title), case-insensitively, listed with their kind; Esc closes it and returns focus to the previous element.
13. Given the search dialog lists a task and the user selects it (click or Enter), then the dialog closes, the Taken tab opens and that card's inspector is open; selecting a date switches to Kalender showing the range containing it. With no match it shows "Niets gevonden".

## UX / behaviour notes
- ⌘K decision: client-side quick-jump over the dates and tasks already fetched (views endpoints), no new API. Minimum 2 characters before results show; up to 8 results.
- Date-range switcher label uses Dutch short weekday and month.
- Sub-bar content is owned by each tab; the shell only reserves the slot.
- Existing behaviour (login, Plan sheet, Meer sections, registry extras) keeps working; extra tab sections render inside the pane, not below the fold.

## Risks and assumptions
- Riskiest: viewport-locked panes on iOS Safari (dynamic toolbar, 100vh). Use dynamic viewport units; verified by Playwright iPad run, not jsdom.
- Assumption (Decision log): phone uses a bottom tab bar; breakpoint is the existing layoutFor phone threshold (744px) not 768px, to avoid a second breakpoint.
- Assumption: Overzicht counts show open cards only.
- Assumption: ⌘K is quick-jump, not a command palette.

## Effort and sequencing
L. Foundation for HC-25 and HC-26. Slices: (1) shell with top bar, no sidebar/H1, phone bottom bar; (2) sub-bar slot and range switcher; (3) Overzicht split, merged task pane, Schoolnieuws drawer; (4) empty states and row density; (5) ⌘K dialog.

## Open questions
None blocking (assumptions above recorded).
