# PRD: Uitjes (ideas for days out)

> Status: draft · Owner: product-manager · Backlog: M5 / HC-31

## Problem
Dan collects ideas for days out (theatre, markets, museums) in a screenshot/Markdown list. They live outside the app, so they are forgotten or clutter the calendar. He wants a place to browse ideas, explicitly not events.

## Goal and success measure
A calm "ideas" area in the family app (supports the "one place for family life" outcome in docs/GOAL.md). Success: Dan updates one file and the family sees upcoming ideas in Meer within a day, with zero calendar entries created.

## Users and user stories
- As a parent, I want a list of upcoming ideas so that I can pick a day out quickly.
- As a parent, I want to filter "deze week / deze maand / alles" so that I see what fits now.
- As Dan, I want to maintain one Markdown file so that adding ideas needs no app UI.

## Scope
Slice 1: grammar + parser + seed file. Slice 2: automation endpoint that replaces the stored set, plus read API. Slice 3: "Uitjes" screen under Meer (Dutch UI).
- Fields per idea: title, date or date range (optional; TIP items have none), place, short description, age hint (4+, 6+), link.
- Read-only list grouped by month, upcoming first, past ideas hidden, TIP items in a "Tips" group at the end. Filter: deze week / deze maand / alles (default alles).
- Links: new tab, rel="noopener noreferrer", only http(s) accepted.
- Overzicht hint "Uitjes deze week": decided NO for v1.

## Source format (grammar)
No front matter. `## <maand jaar>` (e.g. `## December 2026`) starts a month; `## Tips` for undated. Each idea is one `- ` bullet; fields separated by ` · `, any order, recognised by shape:
- date: `datum: 2 dec`, `11–13 dec`, `16 dec t/m 3 jan` (year from the heading; t/m may cross into next year)
- age: `4+`; time: `15:00`; url: starts with `https://` (or `www.`, upgraded to https)
- first unlabelled field = title; `plaats: X` or second unlabelled = place; anything left = description.
Example: `- datum: 2 dec · Fan van Sinterklaas · Haventheater IJmuiden · 4+ · 15:00 · https://www.haventheaterijmuiden.nl`
Forgiving: unknown or unparseable lines/bullets are shown as plain text in the nearest group (or "Overig"), never dropped. Seed: docs/reference/uitjes/2026-12.md.

## Non-goals
- Never in any calendar, no invites, no tasks, not in the digest (v1).
- No editing in the app, no rating/saving, no scraping or auto-discovery of events.
- No HTML/markdown rendering beyond the grammar.

## Acceptance criteria
1. Given the seed file, when parsed, then all 12 ideas appear with correct dates, ages, times and https links, and TIP items have no date.
2. Given a bullet the parser cannot understand, when the list renders, then its raw text is shown (escaped), not dropped.
3. Given today is 2026-12-10, when the screen opens, then past ideas (2 dec) are hidden and ranges still running (16 dec t/m 3 jan) are shown.
4. Given filter "deze week", when selected, then only ideas overlapping the current week show; "deze maand" likewise for the month; "alles" shows all, TIPs last.
5. Given a URL like `javascript:alert(1)` or text containing `<script>`, when rendered, then no link is created and the text is escaped.
6. Given a valid link, when tapped, then it opens in a new tab with rel noopener.
7. Given a new file is posted to the endpoint, when stored, then the previous set is fully replaced; an unauthenticated post is rejected.
8. Given any idea, when calendars, tasks or the digest are generated, then no Uitjes data appears.
9. Given an empty set, when the screen opens, then a friendly Dutch empty state shows.

## UX / behaviour notes
Entry "Uitjes" in Meer. Cards: title, date chip, place, age pill, description, "Website" link. Show "Bijgewerkt op <date>" so stale data is visible.

## Risks and assumptions
Riskiest: the daily Claude run reliably reads Drive and posts the file. Test early with the seed file via the endpoint. Assumption: file content is untrusted; all output escaped, URLs allowlisted. Assumption: dates have no year except via the month heading.

## Effort and sequencing
M (3 slices), value lane, after HC-30. Depends on the automation endpoint pattern already used for other daily imports.

## Open questions
1. Source location: default = "uitjes.md" in Drive folder "Parent OS input" (read-only), posted by the daily Claude run (Worker cannot read Drive). Alternative: data/uitjes.md in repo (needs a deploy per change). OK with Drive?
2. Overzicht hint "Uitjes deze week": default no.
3. A short "Uitjes dit weekend" line in the Sunday digest: default no.
