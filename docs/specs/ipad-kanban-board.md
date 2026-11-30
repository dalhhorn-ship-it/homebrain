# PRD: Kanban board in Taken

> Status: approved · 2026-11-29 · by mission ipad-kanban · Owner: product-manager · Backlog: M4 / HC-25

> Decision: [0013 — Card position scheme for the kanban board](../decisions/0013-card-position.md).

## Problem
The Taken tab is a list. Parents want to see what is untriaged, planned, in progress and done at a glance, move work between columns and take ownership with a tap. Dan's spec: docs/reference/ipad/tasks-kanban-layout.md.

## Goal and success measure
GOAL.md: shared household tasks are visible, owned and not forgotten. Success: a parent can create, assign, move and finish a task on the iPad without leaving the board, and the result is still there after a reload.

## Users and user stories
- As a parent, I want to drag a task to Bezig so that my partner sees I am on it.
- As a parent, I want to grab an unassigned task with one tap.
- As a parent, I want to add a task straight into a column.
- As a parent, I want to open a task next to the board to edit it and see which school mail it came from.

## Scope
1. Sub-bar (inside the HC-24 shell): scope tabs "Mijn taken" | "Niet toegewezen" | "Alles"; switcher "Bord" | "Lijst"; filter pills Kind, Eigenaar, Deadline; toggle "Klaar tonen".
2. Board: columns **Triage, Te doen, Bezig, Klaar**, fixed 300px, horizontal scroll, each column scrolls vertically with a sticky header (icon, title, count, "+").
3. Klaar collapses to a 40px strip (rotated title + count).
4. Cards, inline create, inspector drawer, drag and drop, context menu, persistence, list view.

### Mapping to existing data
Cards already have `status` (open|done), `column` (free text, in practice inbox|todo|doing|done), `owner` (Dan|Partner|Unassigned). Mapping, unchanged semantics: Triage = `inbox`, Te doen = `todo`, Bezig = `doing`, Klaar = `done`; `status` is derived (done iff column done, as `statusFor` does today); unknown column values show in Te doen; `owner` is independent of the column (Triage does not force Unassigned). Labels move from "Inbox / To do / Doing" to the Dutch ones. New field: `position` (see API).

### Subtasks
The model has no subtasks, so the card shows no counter and the inspector no checklist (non-goal; follow-up item if wanted).

## Non-goals
Subtasks and checklists, custom columns, swim lanes, multi-select, undo history, realtime sync between devices (reload or refetch on focus is enough), card images, labels beyond kind/subject.

## Acceptance criteria
1. Given the Taken tab, then a sub-bar shows buttons "Mijn taken", "Niet toegewezen", "Alles" (one `aria-pressed`), "Bord"/"Lijst", filter pills "Kind", "Eigenaar", "Deadline" and a switch "Klaar tonen". Default: "Mijn taken" and "Bord".
2. Given cards, when scope is "Mijn taken", then only cards with owner = me show; "Niet toegewezen" only owner Unassigned; "Alles" all. Each tab shows a count.
3. Given the board, then four columns render with headings Triage, Te doen, Bezig, Klaar in that order, each exposing its count (`aria-label` like "Bezig, 2 taken") and a "+" button named "Taak toevoegen in Bezig".
4. Given cards with column inbox/todo/doing/done, then each appears in the matching column; an open card with an unknown column appears in Te doen; a card with status done appears in Klaar.
5. Given the Klaar column, when the user clicks its collapse button, then it renders as a strip (`data-collapsed="true"`, 40px) showing the count; clicking again expands it. "Klaar tonen" off hides the column entirely.
6. Given a card, then it shows the title (CSS clamped to 2 lines), a kind label (taak/oefenen/meenemen as Taak/Oefenen/Meenemen) and kid name if any, due date at the left of the bottom strip (e.g. "do 3 dec", "Verlopen" style when past and open), and at the right the owner avatar (initial) or, when Unassigned, a button "Wijs toe". No subtask counter is rendered.
7. Given the user clicks "Wijs toe" on a card, then a small menu lists "Dan" and "Partner"; choosing one sends PATCH with owner and the card shows the avatar without opening the inspector.
8. Given the user clicks "+" in a column, then an input card with focus appears at the top of that column; Enter with a non-empty title POSTs a card in that column (owner = me when scope is "Mijn taken", else Unassigned) and the card appears at the top; Esc or an empty blur cancels without a request.
9. Given a card, when the user clicks it, then an inspector (`role="complementary"`, aria-label "Taakdetails", ~400px wide) opens at the right while the board stays visible, showing: status select (Triage/Te doen/Bezig/Klaar), owner select, editable title, notes textarea, due date input and, when present, a "Bron" line naming the linked source (mail subject or date title, no mail body).
10. Given the inspector is open, then it closes on Esc, on its "Sluiten" button and on a click outside it; edits to title, notes, due, owner or status are saved (PATCH) on blur/change, and the card on the board updates.
11. Given a card is dragged (dragstart, dragover, drop) to another column, then a full-width placeholder shows where it lands during dragover, and on drop the card sits there, a PATCH with column and placement is sent, and dropping into Klaar marks it done (strikethrough) while dropping out of Klaar reopens it.
12. Given a card is dropped between two cards in the same column, then after a reload it keeps that order.
13. Given a card receives a contextmenu event (right-click) or a pointer press of at least 500ms without movement, then a menu opens with "Verplaats naar" (four statuses), "Wijs toe aan" (Dan, Partner, Niemand) and "Deadline instellen" (date input); each action saves and closes the menu; Esc closes it unchanged.
14. Given a PATCH or POST fails, then the UI reverts the optimistic change and shows "Opslaan mislukt" (role status).
15. Given scope "Alles" and filters, when Kind = Loui and Deadline = "Deze week", then only matching cards show; pills show the active value and a clear action.
16. Given "Lijst" is chosen, then the same cards show as 36-40px rows grouped by column with the same scope, filters, tick and avatar; the choice survives a tab switch.
17. Given an empty column, then no bordered box is drawn, only a subtle "+ Taak toevoegen" button near the top.
18. Given the API (server tests): PATCH `/views/cards/:id` accepts any of `column`, `owner`, `title`, `notes`, `due`, `kidId`, `placeAfter` (card id in the target column, or null = top); unknown keys and invalid values return 400; unknown id 404; the response card has the new `column`, derived `done`, and `position` consistent with `placeAfter`. POST `/views/cards` with `{title, column?, owner?}` creates a card (validated by the existing card rules) at the top of its column. GET `/views/tasks` returns cards ordered by column then `position`, each with `position`, `notes`, `source` ({kind, label} or null).
19. Given a card moved, reassigned and edited via the API, when tasks are fetched again from a fresh app instance on the same database, then all changes are present (data survives reload).
20. Given a migration for `cards.position` (new file in migrations/, applied only when merged), then existing rows get a stable position by created_at and the existing tick/PATCH endpoints and triage card creation keep working with the default.

## UX / behaviour notes
- Touch: drag starts after small movement or from the card; long press without movement opens the menu; right-click and menu are the non-drag path (also covers keyboard users).
- Portrait: fixed column width, horizontal swipe with snap.
- Optimistic updates with rollback (criterion 14).
- Placement: server computes `position` from `placeAfter` (midpoint, renumber when gaps get tiny); client never invents positions.

## Risks and assumptions
- Riskiest: touch drag-and-drop on iPad Safari (conflicts with scroll and long-press). Mitigation: context menu offers every move; verify drag in Playwright iPad run first.
- Assumption: existing PATCH route is extended instead of adding a new one; its current 2-field contract stays valid.
- Assumption: Triage = `inbox` column (no data migration of column values).
- Assumption: "Deadline" filter options: Verlopen, Deze week, Later, Geen.
- Assumption: new tasks created in "Mijn taken" scope get owner = me.
- Assumption: no concurrency control; last write wins.

## Effort and sequencing
L. After HC-24. Slices: (1) migration + API (PATCH/POST/GET fields); (2) read-only board with columns, cards, scope, collapse; (3) inline create + assign + inspector; (4) drag and drop + placeholder; (5) context menu, filters, list view.

## Open questions
None blocking. Follow-up candidate: subtasks.
