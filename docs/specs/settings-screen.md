# PRD: Instellingen as a real screen (reorganise existing settings)

> Status: approved · 2026-12-05 · by user in chat ("Ok ga door", answers = recommended: own menu entry yes; Wandscherm/Automatisering in both places; hide n/a channels on phone; name "Wat de app verstuurt") · Owner: product-manager · Backlog: M6 / HC-62 (slice 1 S/M: own destination, sections, saving; slice 2 S: matrix cards on phone) · Design: docs/design/settings-screen/design.md

## Problem
Dan, 2026-12-05: "Ik mis een goed settings screen, waar is dat gebleven". Settings exist but are scattered: Instellingen is the last row of Meer, shows one button, a theme row, "Ingelogd als Dan" and filler text. Ouders (HC-46) and the channel matrix (HC-38/HC-51) sit behind "Wat gaat waarheen": 4 taps from the phone. Labels are cryptic, feedback is doubled (toast plus inline line), a load error has no way out.

## Goal and success measure
Parents find and change who gets mail and what leaves the app quickly and with confidence (GOAL: parents stay in control). Measure: Instellingen reachable in 2 taps on phone and 1 on iPad; all six sections on one page; no horizontal scroll at 390 px.

## Users and user stories
- As a parent, I want Instellingen as its own entry so that I find it without digging in Meer.
- As a parent, I want sections with plain headings so that I see Ouders, meldingen and thema at once.
- As a parent on a phone, I want each kind as a card with its switches so that I can toggle without scrolling sideways.

## Scope
- Reorganise only. Slice 1: Instellingen own destination (phone: last row of the hamburger menu under a divider; iPad: gear button at the right of the tab bar, `aria-current="page"`); removed from Meer; `?tab=meer` deep link to Instellingen redirects. One page, h1 Instellingen, h2 per section in order: Gezin (Ouders, HC-46), Agenda en meldingen (matrix, HC-38/HC-51), Weergave (Thema, HC-50), Wandscherm (link row), Automatisering (link row with status pill), Account (Ingelogd als, Uitloggen as secondary button). Auto-save with one toast; skeleton rows; retry on load error; offline state.
- Slice 2: matrix on phone as one card per kind, 56 px switch row per channel, helper text next to its switch, n/a channels hidden. iPad keeps the grid. "Standaard herstellen" as slim text button; change log collapsed.
- iPad >= 744 px: sticky section list (`nav aria-label="Instellingen"`) plus content column max 720 px; below 744 px one column.

## Non-goals
No new settings, no sub-screens other than links to Wandscherm/Automatisering, no Save button, audit log kept. Later (designer suggestions, each needs its own PRD): quiet hours for mail; "Test-melding versturen" per parent; data export/backup; app version and last-sync line; kids list in Gezin (omitted, data not in settings).

## Acceptance criteria
1. Given a phone (<744 px), when the hamburger menu opens, then "Instellingen" is the last row after a divider, and one tap opens the page; Meer no longer lists it.
2. Given iPad (>=744 px), when the app loads, then a 44x44 gear button with `aria-label="Instellingen"` is in the tab bar and is `aria-current="page"` while open.
3. Given `?tab=meer` with the old Instellingen target, when opened, then the Instellingen page shows.
4. Given the page, then it has one h1 and six h2 sections in the order Gezin, Agenda en meldingen, Weergave, Wandscherm, Automatisering, Account; "Meer instellingen volgen." is gone.
5. Given iPad, then a sticky section list with the current section marked is shown; given phone, then it is hidden and there is no horizontal scroll at 390 px.
6. Given a toggle or the theme changes, when saved, then exactly one confirmation (toast "Opgeslagen.") shows and no inline status line; the theme applies instantly with no toast.
7. Given a failed save, then the switch snaps back, the toast "Opslaan lukte niet. Probeer het opnieuw." shows and focus stays on the switch.
8. Given a section fails to load, then it shows "<naam> laden lukte niet." with a "Opnieuw proberen" button, and other sections still work; while loading, two skeleton rows show.
9. Given offline, then switches are disabled with "Geen verbinding. Wijzigen kan straks weer." and Thema still works.
10. Given a phone, when the matrix shows, then there is one card per kind with one row per applicable channel, the switch with a 44x44 target, helper text beside its channel, n/a channels not shown, and a kind with no switches omitted.
11. Given iPad, then the matrix is a grid with a sticky header and 44x44 switch cells; n/a cells not interactive.
12. Given any switch, then it keeps `role="switch"`, `aria-checked`, the name "<kind> in <channel>" and Space toggles it.
13. Given the change log, then it is a closed `<details>` "Laatste wijzigingen" under the matrix; "Standaard herstellen" keeps its alertdialog confirm.
14. Given Weergave, then Thema is a radiogroup Systeem/Licht/Donker (44 px, Systeem on a fresh device), helper "Alleen op dit apparaat."
15. Given Ouders, then the HC-46 behaviour is unchanged: max 2, last active parent's switch disabled with its hint, invalid e-mail rejected inline under the field, saved on blur or Enter.
16. Given Account, then Uitloggen is last on the page and logs out as before; Wandscherm and Automatisering rows open the existing screens.

## Supersedes (locked tests must be updated, not dropped)
- settings-channel-toggles AC6 (layout): phone cards now hide n/a channels and sit on the Instellingen page, not "Meer > Instellingen > Wat gaat waarheen"; the name, role, 44 px and Space parts stay. AC7: "confirmation" is now the single toast. AC10: log still under the matrix, now collapsed. Rest unchanged (data, API, defaults, 400/401).
- settings-kanban-channel AC11: kept; only the location changes (and n/a "–" cells are hidden on phone).
- parents-in-settings A-series: unchanged; only the location moves (Meer > Instellingen > Ouders becomes the Gezin section); A4 message is shown inline.
- mijn-week-tab-print-margins-theme AC9: Thema still offers Systeem/Licht/Donker; control changes from chips to a radiogroup. AC10-15 unchanged.

## UX / behaviour notes
Matrix section named per Q4. Empty states: "Nog geen ouders ingesteld.", "Er zijn nog geen meldingen om in te stellen." (the HC-46 "Geen actieve ouder" notice stays). 401 keeps the existing return to login. Contrast of muted helper text 4.5:1 in both themes.

## Risks and assumptions
Riskiest: moving Instellingen out of Meer breaks locked tests and muscle memory; mitigate with the redirect and a list of updated tests in the PR. Assumption: sections load independently from existing endpoints (architect to confirm); no API changes.

## Effort and sequencing
Slice 1 M (routing, six sections, states), slice 2 S (phone presentation). Value lane; slice 1 first.

## Open questions (recommended answer first)
1. Own menu entry plus iPad gear, or top of Meer? Recommend own entry (2 taps).
2. Wandscherm/Automatisering: only in Instellingen, only Meer, or both? Recommend both (link rows here; they are working screens that stay in Meer).
3. Phone: hide or grey out n/a channels? Recommend hide.
4. Matrix section name: "Wat de app verstuurt" or "Meldingen"? Recommend "Wat de app verstuurt" with the intro "Kies welke gegevens van de kinderen de app verlaten."
