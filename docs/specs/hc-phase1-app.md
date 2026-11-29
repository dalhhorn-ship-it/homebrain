# PRD: Home Copilot responsive app and + Plan

> Status: approved · 2026-11-29 · by mission hc-phase1 · Owner: product-manager · Backlog: M1 HC-9, HC-10

## Problem
Dates, tests and tasks extracted from school email are useless if the two parents cannot see and act on them quickly. Today they live in newsletters and memory. Both parents need one Dutch, phone-first place showing what is coming, who owns what, and what is uncertain.

## Goal and success measure
Traces to GOAL outcome "web app" and acceptance criteria 3, 5, 7. Success: both parents use the app on phone and laptop; every card older than 3 days has an owner; a reassignment on one device appears on the other within seconds; Toetsen lists every test with 2-3 practise moments.

## Users and user stories
- As a parent, I want an Overzicht of this week's dates, my cards and school-news summaries so I can check in 30 seconds.
- As a parent, I want a Kalender (month and week) of all Dates, filterable per child and layer, so I see the whole picture.
- As a parent, I want every test in Toetsen with 2-3 tickable practise moments so Loui prepares in time.
- As a parent, I want a kanban of cards with one owner each so there is no debate over who does what.
- As a parent, I want to add a date, task or note by hand (+ Plan) so things not in email are captured.

## Scope
- Responsive PWA in Dutch (phone, tablet, laptop), installable to home screen, behind the parent login (HC-4). Keep the copilothome design look (docs/reference/copilothome/design-system); copy is Dutch; no "send" wording.
- Tabs: **Overzicht** (this week's Dates, my cards, Schoolnieuws summaries, review count), **Kalender** (month + week views, all Dates, filters child and layer), **Toetsen** (every test, 2-3 practise moments each, tickable), **Taken** (Inbox / To do / Doing / Done; owner on each card; filters owner, child, status), **Meer** (review queue, Schoolnieuws archive, Automatisering run reports, settings).
- **+ Plan** (HC-10): form for Date, Card or Note; type templates that prefill prep cards (e.g. verjaardag, toets, uitje); tapping an empty day in Kalender prefills the date; free text with no clear structure is stored as a draft for the next triage run (visible in Inbox as "concept").
- Data is shared server-side so both devices see the same state.

## Non-goals
- Native app, push notifications (M2), lock-screen widgets.
- Loui/Edial login; sending messages to anyone; two-way calendar sync; personal or work to-dos.
- Offline editing (read of last-loaded page only).

## Acceptance criteria
1. Given a signed-in allowlisted parent on a 390px-wide viewport, when the app loads, then five tabs Overzicht, Kalender, Toetsen, Taken, Meer and a "+ Plan" button are visible in Dutch and no horizontal scroll occurs; same at 768px and 1280px.
2. Given a visitor not on the allowlist or not signed in, when any app or API route is requested, then access is refused and no data is returned.
3. Given seeded Dates (study day, holiday, birthday, school event) for two children, when Kalender is opened in month and in week view, then all Dates appear on the correct days; and when the filter is set to one child or one layer, then only matching Dates remain.
4. Given the Klassenbrief 4 fixture processed, when Toetsen is opened, then exactly 2 tests are listed, each with 2-3 practise moments with checkboxes; ticking one persists after reload and shows on a second session.
5. Given a card owned by parent A, when parent B's session reassigns it to B and A's session refreshes (or polls), then A sees the new owner within 5 seconds (tested with two sessions).
6. Given cards in all four columns, when a card is moved to Doing, then it persists; and when filtering by owner, only that owner's cards show.
7. Given a card in Inbox without owner older than 3 days, when Taken is viewed, then it is flagged "zonder eigenaar".
8. Given Schoolnieuws summaries exist, when Overzicht loads, then the latest summaries (3-5 bullets each) show with source and date, and Meer shows the full archive newest first.
9. Given the review queue has N open items, when Overzicht loads, then a badge shows N and links to Meer -> Review queue.
10. Given the + Plan form, when a parent saves a Date with title, date and child, then it appears in Kalender; when a Card with owner is saved, it appears in Taken/To do; when a type template (e.g. verjaardag) is chosen, then prep cards are prefilled and editable before saving.
11. Given Kalender is shown, when a parent taps an empty day, then + Plan opens with that date prefilled.
12. Given free text with no recognisable date or owner is submitted via + Plan, when saved, then it is stored as a draft (concept) and is included as input in the next triage run (tested with the stand-in triage), and is not shown as a Date.
13. Given Meer -> Automatisering, when a run report exists, then it lists read, made, skipped, sent on, cost and errors per run.
14. Given an HTML-like string in any title (e.g. `<script>`), when displayed, then it is rendered as text.
15. Given the manifest and service worker, when audited, then the app is installable (name, icons, standalone display) and all UI strings are Dutch.

## UX / behaviour notes
- Empty states in Dutch ("Geen toetsen deze week"). Dates carry layer colour (school, holiday, family, birthday) and child chip.
- Errors show a short Dutch message with retry; stale-data banner if refresh fails.
- Tests and to-dos never appear as calendar invites; Kalender shows tests only as in-app markers if the Toetsen filter is on.
- Practise moments are cards of type "oefenen" linked to a test.

## Risks and assumptions
- Riskiest: "within seconds" cross-device refresh without real push; assumption: short polling (<= 5 s while visible) is enough. Tested with two sessions.
- Assumption: Taken kanban uses buttons/menu to move cards (drag optional) so it works on touch.
- Assumption: no real Google login in tests; a stand-in auth with an allowlist is used.
- Assumption: type templates are a fixed small set (verjaardag, toets, uitje, studiedag) editable in code, not in UI.
- Assumption: design system is used visually only; its English copy is replaced.

## Effort and sequencing
L (HC-9) + S (HC-10). Depends on HC-3 data, HC-4 sign-in. Slices: shell + auth gate; Overzicht + Kalender; Toetsen; Taken + sync; Meer; + Plan. Feeds digest, Loui's week and wall mode.

## Open questions
None blocking (mission mode). Template set and design polish can change after Dan's first use.
