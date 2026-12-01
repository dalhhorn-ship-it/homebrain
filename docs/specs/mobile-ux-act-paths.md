# PRD: Phone "act" paths — make Taken, + Plan, Controleren, Loui's week and the rest as finished as the read paths

> Status: approved · 2026-11-30 · by user in chat ("Ok bouw"; the 10 defaults apply, Q7: nothing stored on the device) · Owner: product-manager · Backlog: M6 / HC-33 · Source: docs/reviews/ux-review-2026-11-30.md (improvements 1-11, all covered) · Written 2026-11-30 at Dan's request ("dek 1 tot 11 af")

> **Pickup note (2026-11-30):** renumbered HC-29 → HC-32 → HC-33 (those IDs were taken on main by other threads; commits and tech-debt notes up to 2026-11-30 say "Refs: HC-32"). The UX review ran on code from before HC-28, HC-31 and the HC-29 Quick-plan draft. Before approval or build: re-run the review's checks on current main and strike what is already fixed (likely parts of review #5 Loui's week, #1 Taken default, #9 digest "- - "); align slice 2 (+ Plan form) with docs/specs/quick-plan-modal.md (HC-29) so the form is not specified twice. "HC-28 slice 2 first" for slice 5 is now met (HC-28 is live).

## Problem
The independent UX review (2026-11-30, Playwright at 360x640, 390x844, 820x1180, throttled and offline) found no blockers but eight Majors. Reading on a phone is good (Overzicht, Toetsen, search). Acting is not: Taken opens on an empty column, the Kind/Eigenaar/Deadline filters do not open at any width, forms are unstyled, the Overzicht banner lands on the wrong screen, proposals lack context, reassigning/ticking/discarding is silent and cannot be undone, a dropped connection looks like being logged out. This directly threatens GOAL criteria 5 (every card has an owner, reassigning shows on the other phone), 6 (under 10% of auto-created items discarded or edited: parents can only judge what they understand) and 7 (Loui can tell what is coming), and the partner's trust before the 19 Dec target.

## Goal and success measure
One calm, trustworthy overview that works with a thumb (GOAL). Success: the partner can, on an iPhone, open Taken, find and finish a task, hand one over, plan an appointment, and accept or reject a proposal without help and without a mistaken tap being permanent. Measured by the acceptance criteria below (Playwright at the three viewports) and by Dan/partner using it for two weeks without asking "where did it go".

## Users and user stories
- As a parent on a phone, I want Taken to open on my tasks so I do not swipe past an empty column.
- As a parent, I want forms with labels above fields and big buttons so + Plan is usable one-handed.
- As a parent, I want to filter tasks by child/owner/deadline so I see only what matters.
- As a parent, I want one tap from the banner to the proposals, each with child, kind and source mail, so I can accept or reject in seconds, and undo a wrong tap.
- As a parent, I want a short confirmation with "Ongedaan maken" after every change so I trust what happened.
- As Loui (9) and his parents, I want the printed week to show practice on the day it is planned, and a parent to set up the wall screen without help.
- As a parent on a bad connection, I want to be told "geen verbinding" instead of seeing the login screen.
- As Dan, I want Schoolnieuws and the run report in plain Dutch.

## Scope
Eight slices, each independently shippable, in this order (follows review section 4). Item order is the build order.

**Slice 1 — Quick fixes: banner link, Meer count, task filters** (review #3 part, #4). Banner opens Controleren directly; Meer → Controleren shows the open count; the three Taken filter menus open fully, can be chosen, show the choice on the chip with a remove control, and close on outside tap. Could be shipped as bug fixes.

**Slice 2 — Phone forms** (#2, form part of #11). One shared form look (the task detail drawer is the reference): label above full-width field, controls >= 44 px, inputs >= 16 px, one primary and one cancel. Applies to + Plan, Controleren edit, Loui's week picker, Meer → Automatisering run row, and the HC-28 Schema form if shipped. Sheets trap focus, close on Escape and return focus.

**Slice 3 — Taken on a phone** (#1, #7, task-row part of #11). Phone default is the list view (Q1), board stays on tablet/laptop unchanged; view survives reload; switch and filter entry visible at 360 px; "Concepten" collapsible to one row; reassign names its action; confirmation plus undo for reassign, tick and + Plan save; inline "Nieuwe taak" keeps its text; late tasks marked everywhere; task-row controls >= 44 px tap area.

**Slice 4 — Controleren: decide with context** (#3 rest, #6 tappable Voorstel). Proposal card shows title, date as "do 3 dec", kind, child, source mail subject/summary, reason in Dutch; date picker; failed save names the field; Accepteren primary, Weggooien secondary with undo; tapping a "Voorstel" in the agenda leads to that proposal.

**Slice 5 — Loui's week and wall setup** (#5). See "Relation to HC-28" below. Adds on-screen print/back controls and styled page, tick boxes, ordering, wall link create/copy/revoke from Meer, and wall content for "Alleen Loui".

**Slice 6 — Overzicht on a phone and Schoolnieuws** (#6 density, #9). First viewport shows next dates and my tasks; agenda row <= 72 px; due date never wraps; Schoolnieuws summaries with subject/sender heading, bullet list, Dutch "Wat we ermee deden" line, no "[link verwijderd]" in sentences; run report without internal codes.

**Slice 7 — Poor connection and navigation** (#8). Conservative variant only (Q7 default): no family content stored on the device; "geen verbinding" state instead of login screen; in-session memory of tabs already visited; instant tick with revert on failure; Back closes sheet/drawer/Meer section.

**Slice 8 — Kalender on a phone, touch targets, wording** (#10, rest of #11). Day markers that cannot be misread, "+ Plan op deze dag" button instead of an auto-opening sheet, Maand/Week visible, week default on phone (Q8); global 44 px tap areas, login margin, no "⌘K" on touch, top bar on one line at 768-900 px, agreed wording, Meer re-tap, one h1 per screen, empty strip above the tab bar removed.

### Relation to HC-28 (docs/specs/calendar-recurring-maillinks.md, approved, in progress)
HC-28 already delivers (not repeated here): holiday/study-day tint in Kalender and Overzicht (AC 1-4); Schema table, API and screen (AC 5-11); Loui's week with seven days ma-zo always shown, "School" / "School (korte dag)" lines, practise cards on their due date even when the test is in a later week (AC 12-15, the live regression), print on one A4 page (AC 16), "Binnenkort" block (AC 25), a per-kid week for Loui and Edial with a kid switcher (AC 28); "Open mail" links on agenda cards, kanban cards, inspector and review items (AC 17-22); Taken opens on scope "Alles" and Toetsen grouped per kid (AC 23-24).
This PRD adds on top, without contradicting any of it:
- Slice 5: on-screen "Afdrukken" and back controls, a styled (not bare black text) page, tick boxes on practise lines, practise moments in date order, a check of weekend lines, wall link create/copy/revoke, wall content for "Alleen Loui". The per-kid week from HC-28 AC28 is the page being refined; criteria here apply to both kids.
- Slice 4: shows the HC-28 "Open mail" link on a proposal when present; this PRD adds the subject/summary line, kind, child and reason, and does not build the link.
- Slice 8: HC-28's holiday tint is the holiday/study-day signal; this PRD adds per-kind markers and a legend so tests and events are distinguishable from it.
- Slice 2: the HC-28 Schema form and week picker get the shared form look.
**Ordering dependency:** slice 5 starts after HC-28 slice 2 (Loui's week) is merged; slices 2, 4 and 8 pick up HC-28 screens as they exist and may ship first (criteria then apply to the screens present). **Conflict handled by assumption:** HC-28 AC23 makes Taken open on "Alles"; the review observed "Mijn taken". HC-28 wins; slice 3 does not change the scope default, it makes the phone list show the first open task row without scrolling (criterion 13). If Dan wants "Mijn taken" on phones, that is a new decision.

### Reconciliation with backlog and tech debt
No existing BACKLOG item (HC-17, HC-18, HC-23 in M2; HC-28 in M5) covers any finding other than the overlap above. TECH-DEBT: TD-021 (wall 32px and Loui A4 capacity without acceptance tests) and TD-012 (inline styles in the print page) touch slice 5 and are noted, not absorbed; the wall rate limit TD-010 becomes relevant if wall-link creation gets a UI (slice 5), left as is.

## Non-goals
- No redesign: keep the dark visual language, type scale and kind icons; no light theme (raised as Q4 only).
- Agenda cards, the Toetsen tab, search, the tablet/laptop Overzicht split view, the bottom tab bar and the "Lijst" view layout stay as they are.
- Run report content (Gelezen/Gemaakt/Weggelaten/Doorgestuurd/Kosten/Fouten) stays; only layout and codes change.
- No offline storage of family data on the device (Q7), no new push, no new data model for tasks.
- No change to HC-28 behaviour, to calendar-invite kinds (HC-23), or to the triage prompt.
- No real-device (iPhone/Android hardware), screen-reader or production Cloudflare Access verification in this PRD; listed as manual follow-up.

## Acceptance criteria
Viewports: P1 = 360x640, P2 = 390x844, T = 820x1180, unless stated. "Tap area" means the clickable box, not the visual size.

**Slice 1 — Quick fixes**
1. Given proposals are waiting, when I tap the Overzicht banner "n voorstellen wachten op jouw check" at P1, P2 and T, then the Controleren list opens directly, not the Meer menu.
2. Given n open proposals, when I open Meer, then "Controleren" shows n; with 0 it shows no number (or 0).
3. Given Taken, when I tap Kind, Eigenaar or Deadline at P1, T and 1280 wide, then every option is fully visible and a hit test on each option lands on that option.
4. Given a filter menu is open, when I choose an option, then the board/list is filtered, the chip shows the choice, and a control on the chip removes it and restores the unfiltered view.
5. Given a filter menu is open, when I tap outside it or press Escape, then it closes without changing the filter.

**Slice 2 — Phone forms**
6. Given + Plan, Controleren edit, Loui's week picker, Automatisering and (if present) the Schema form at P1, then each label sits above its own full-width field and no label shares a line with another field.
7. Given those forms at P1 and P2, then every input, select and button has a tap area of at least 44 px height.
8. Given those forms, then every input and select has a computed font size of at least 16 px (so iOS Safari does not zoom on focus).
9. Given + Plan, then exactly one primary action ("Opslaan", visually distinct) and exactly one way to cancel exist; no third "Sluiten".
10. Given + Plan with soort "Verjaardag" at P1, then each prep task title in "Voorbereiding" is fully readable (wraps or scrolls inside its field).
11. Given Meer → Automatisering at P1, then a closed run row looks like a normal list row and an opened row shows a readable report with no overlapping text.
12. Given any sheet (+ Plan, Controleren edit) is open, then Tab stays inside it, Escape closes it, and focus returns to the control that opened it.

**Slice 3 — Taken on a phone**
13. Given at least one open task and width under 700 px, when I open Taken, then the first open task row is visible in the first viewport at P1 and P2, with no horizontal scrolling; the scope default stays "Alles" (HC-28).
14. Given the board is shown at any width, then an empty column never fills the first viewport while other columns have cards.
15. Given Taken at P1, then the Bord/Lijst switch and the filter entry point are visible without scrolling the sub-bar.
16. Given I chose Bord or Lijst, when I reload, then the same view is shown.
17. Given at least one concept exists and "Concepten" is collapsed at P1, then it takes at most one row of height and the task area is not reduced by more than that row.
18. Given T and 1280 wide, then Taken shows the board exactly as before (same columns, drag and inspector).
19. Given a task, when I reassign it, then the control names the action ("Geef aan <naam>") or asks who; it is never a single tap on an unlabelled initial. Given a reassignment, then a second session sees it within the existing 5-second refresh (GOAL criterion 5).
20. Given I reassign or tick a task, then a message states what happened ("Gegeven aan Partner", "Klaar") with "Ongedaan maken" for at least 5 seconds; tapping it restores the previous state, also on the other session.
21. Given I save a + Plan item, then a message states what was created ("Verjaardag oma Riet gepland, 2 taken gemaakt") with "Ongedaan maken" for at least 5 seconds, which removes the date and its created tasks.
22. Given text typed in "Nieuwe taak", when focus leaves the field, then the task is saved (or the text is kept and visible); it is never silently discarded.
23. Given any task past its due date, then it is visibly marked "te laat" (text, not colour only) in Taken (board, list), Overzicht task pane and prep tasks created already overdue.
24. Given Taken and Overzicht task rows at P1, then tick, owner/reassign, "Wijs toe", per-column "+" and scope chips each have a tap area of at least 44x44 px.

**Slice 4 — Controleren: decide with context**
25. Given a proposal in Controleren, then it shows title, date as "do 3 dec", kind (in words), child when known, source mail subject or summary line and the reason in plain Dutch; two proposals with the same title can be told apart; the HC-28 "Open mail" link is shown when it exists.
26. Given "Aanpassen" on a proposal, then the date is chosen with a date picker; no typed format is required.
27. Given a save fails validation, then the message names the field that is wrong.
28. Given a proposal card, then "Accepteren" is the primary style and "Weggooien" is secondary.
29. Given I tap "Weggooien", then the item leaves the list at once and "Ongedaan maken" is offered for at least 5 seconds (default 10, Q6); tapping it restores the item unchanged.
30. Given the Overzicht agenda has an item with status "Voorstel", when I tap it, then Controleren opens with that proposal visible and highlighted (P1, P2, T).

**Slice 5 — Loui's week and wall setup** (builds on HC-28 AC12-16, 25, 28)
31. Given a practise moment due on a day in the shown week for Loui or Edial, when the week renders, then it appears under that day with a tick box even when its test is in a later week; a test in the shown week appears on its own day and its practise moments are not repeated there.
32. Given several practise moments or items on one day or in the "Binnenkort" list, then they appear in date order, earliest first.
33. Given an item planned on Saturday or Sunday, then it is visible on the page, on screen and in print.
34. Given Loui's/Edial's week on screen, then a visible "Afdrukken" action and a way back to Meer exist, the page is styled to match the app (no bare black text), and both controls are absent from the printed output; a normal week still fits one A4 page (HC-28 AC16).
35. Given Meer, when I create a wall link choosing "Hele gezin" or "Alleen Loui", then a link is created.
36. Given a wall link exists, then Meer shows its scope and lets me see and copy it.
37. Given a wall link, when I revoke it, then opening that link afterwards shows a "link werkt niet meer" page and no data; a new link can be created.
38. Given a wall link "Alleen Loui", then the wall shows his next dates and, in addition, his tests and this week's practise moments; a "Hele gezin" link shows next dates as today (default for Q4).

**Slice 6 — Overzicht on a phone and Schoolnieuws**
39. Given the demo data at P1, then the first viewport of Overzicht shows at least the next three dates and the count or first row of my open tasks.
40. Given an agenda row with a one-line title at P1 and P2, then its height is at most 72 px; it stays tappable (criterion 30).
41. Given a task row at P1, then its due date never breaks across lines.
42. Given a Schoolnieuws summary (Overzicht and Meer), then a heading shows the mail subject or sender and date (Q10).
43. Given a summary with bullets, then the bullets render as a list, one per line, and no literal "- " dashes appear in the text.
44. Given the "Wat we ermee deden" line, then it is visually separate from the bullets and uses Dutch words ("2 data, 1 taak"); the words "Dates" and "Cards" do not appear.
45. Given a summary whose source text contained a stripped link, then the placeholder "[link verwijderd]" is not shown as sentence text.
46. Given Meer → Automatisering, then the default view shows no internal identifiers (no "fx-import-001", no "low_confidence"); they may be viewable behind an explicit "details" action.

**Slice 7 — Poor connection and navigation**
47. Given a valid session and no connection, when I open or reload the app, then a "Geen verbinding" state with "Opnieuw proberen" is shown; the login screen appears only after a real "not signed in" answer.
48. Given no connection, when I switch tab, then within 5 seconds a "geen verbinding" message with retry replaces "Laden..."; there is no endless spinner.
49. Given a tab loaded earlier in this session, when I switch back, then its previous content shows at once and refreshes in the background.
50. Given I tick a test practise moment or a task, then the new state shows within 100 ms; if saving fails, it reverts and a message says so.
51. Given a sheet, drawer or Meer section is open, when I press browser Back, then it closes before the app is left.
52. Given the app has loaded family data, then no API response or family content is persisted on the device between sessions (no IndexedDB, localStorage or Cache Storage entries holding it); in-session memory only.

**Slice 8 — Kalender on a phone, touch targets, wording**
53. Given the month grid at P1 and P2, then a day's marker cannot be read as part of the date (for example dots or a bar per kind, never a number next to the day number), and a legend is available.
54. Given the month grid, then test, event, deadline and task markers are distinguishable from each other and from the HC-28 holiday/study-day tint without tapping.
55. Given an empty day, when I tap it, then it is selected and a "+ Plan op deze dag" button appears; the + Plan sheet does not open by itself.
56. Given Kalender at P1, then "Maand / Week" is visible without scrolling the filter row, and the selected day's list starts within the first viewport.
57. Given today is in the last week of a month, then upcoming days in the next month's greyed row are shown at normal strength.
58. Given a phone width and no stored choice, then Kalender opens in Week view (Q8); Maand stays one tap away and the choice is remembered.
59. Given any screen at P1 and P2, then every interactive control (chips, switches, "‹ Meer", range arrows, search results, top-bar search and "+ Plan") has a tap area of at least 44x44 px.
60. Given the login screen at P1, then text has the standard side margin (at least 16 px).
61. Given a touch layout, then no keyboard-shortcut hint ("⌘K") is shown.
62. Given widths of 768, 820 and 900 px, then the top bar stays on one line (range label and "+ Plan" do not wrap).
63. Given the agreed wording (Q2, Q9), then it is applied everywhere: column "Triage" becomes "Nieuw"; "Alleen app" becomes "Alleen in de app"; "Print week" becomes "Week afdrukken"; "Weg" becomes "Weggooien"; "Project (optioneel)" gets an explanatory hint; "Het volgende Claude-ronde zoekt de datum erbij" becomes "De volgende ronde zoekt de datum erbij"; no parent-facing text names "Claude".
64. Given I am inside a Meer section, when I tap the active "Meer" tab again, then the Meer menu shows.
65. Given any screen, then it has exactly one h1 describing the screen.
66. Given any phone screen at P1 and P2, then no empty strip of about 50 px sits above the tab bar beyond the device safe-area inset.

## Traceability: review item → slice → criteria
| Review # | Improvement | Slice | Criteria |
|---|---|---|---|
| 1 | Taken opens on empty column | 3 | 13-18 (24 for targets) |
| 2 | Forms unstyled | 2 | 6-11 |
| 3 | Banner, proposal context | 1 and 4 | 1, 2 (slice 1); 25-29 (slice 4) |
| 4 | Filters do not open | 1 | 3-5 |
| 5 | Loui's week and wall | 5 | 31-38 (plus HC-28 AC12-16, 25, 28) |
| 6 | Overzicht buried, dead-end agenda | 4 and 6 | 30 (slice 4); 39-41 (slice 6) |
| 7 | Silent actions, no undo | 3 (and 4) | 19-23; 29 for discard |
| 8 | Connection looks like logout | 7 | 47-52 |
| 9 | Schoolnieuws raw | 6 | 42-46 |
| 10 | Kalender on phone | 8 | 53-58 |
| 11 | Targets, wording, slips | 8 (and 2, 3) | 59-66; 12 (sheet focus); 24 (task rows) |

Criteria count per slice: 1 = 5, 2 = 7, 3 = 12, 4 = 6, 5 = 8, 6 = 8, 7 = 6, 8 = 14; total 66. Every review item 1-11 maps to at least one criterion.

GOAL ties: criterion 5 → AC 19, 20; criterion 6 → AC 25-29; criterion 7 → AC 31-38 (with HC-28); the 19 Dec target → slices 1-3 first (review: minimum for a trustworthy phone experience), then 4 and 5.

## UX / behaviour notes
- UI is Dutch. Messages are short, plain, and name the result. Undo messages sit above the tab bar, do not cover the primary action, and are readable by screen readers.
- Empty and error states: "geen verbinding" with retry (slice 7), field-level errors (slice 4), "link werkt niet meer" (slice 5).
- Colour is never the only signal (late marker, markers per kind).
- Keep the tablet/laptop board, split view and agenda cards untouched; the phone changes are width-gated.

## Risks and assumptions
- Riskiest: slice 4 needs source subject, kind and child per proposal from the review API; if missing, the card falls back to what exists and the gap is raised to the architect. Test cheaply by checking the API payload first.
- Slice 7 conflicts with a service-worker/installed-app setup if one exists; the architect must confirm nothing already caches family data.
- Slice 5 wall content depends on the open GOAL question about the tablet; the default (Q4) keeps the wall unchanged for the family link.
- Undo for tick/reassign/plan save needs the server to support reversing an action; if a "plan save" undo is costly, fall back to a delete of what was just created, shown in the message.
- Not testable here: iOS input zoom, on-screen keyboard overlap, safe areas, home-screen install, Back gesture in the installed app, real two-phone sync, production login. These need a manual pass on Dan's and the partner's phones.
- Assumption: the HC-28 default scope "Alles" stays (see above).

## Effort and sequencing
Overall L. Value lane. Order = build order; each slice shippable alone.
1. Quick fixes: S (criteria 1-5).
2. Phone forms: M (6-12).
3. Taken on a phone: M (13-24), M-L if the board is kept on phone.
4. Controleren with context: M (25-30), depends on slice 1; S for the agenda tap only if API gaps are small.
5. Loui's week and wall setup: M (31-38), after HC-28 slice 2.
6. Overzicht on a phone and Schoolnieuws: M (39-46); the summary heading depends on Q10 and on whether mail subjects are stored.
7. Poor connection and navigation: M (47-52).
8. Kalender on a phone, targets, wording: M (53-66).
If scope gets tight, cut in the review's order: slice 8, then slice 7 except criterion 47, then the density half of slice 6, then undo for ticks (keep undo for reassign and discard). Slices 1, 2 and the banner/context parts of 4 are not cut. Before 19 Dec: slices 1-3.

## Open questions (defaults apply unless Dan says otherwise)
1. Bord op de telefoon: standaard de lijst, het bord blijft beschikbaar via de schakelaar. (Default: lijst.)
2. Kolom "Triage": hernoemen naar "Nieuw" (taken die nog uitgezocht moeten worden). Dit is niet hetzelfde als "Niet toegewezen"; we veranderen niets aan hoe taken in kolommen staan.
3. Loui's pagina: oefenmomenten op de dag zelf dat ze gepland staan, en het weekend staat op de pagina. (Dit is al zo afgesproken in HC-28; we controleren het alleen.)
4. Muurscherm: we nemen aan dat er een tablet komt. De link "Hele gezin" blijft zoals nu (alleen datums); de link "Alleen Loui" toont ook zijn toetsen en oefenmomenten van deze week. Donker blijft; een licht thema bouwen we niet.
5. Taak overgeven aan de andere ouder: met één tik op een knop die zegt "Geef aan <naam>", met "Ongedaan maken" erbij. Geen vraag "aan wie?", want er zijn maar twee ouders.
6. Weggegooide voorstellen: 10 seconden ongedaan maken is genoeg; geen aparte lijst met weggegooide items.
7. Offline (privacy, heeft een uitdrukkelijk ja van Dan nodig): standaard bewaren we niets van de week op de telefoon. Zonder verbinding zie je alleen "Geen verbinding, probeer opnieuw", nooit het loginscherm. Alleen als Dan uitdrukkelijk "ja" zegt (het bevat schoolinformatie van de kinderen) maken we daarna een apart voorstel om de laatste week lokaal te bewaren.
8. Kalender op de telefoon: opent standaard in weekweergave; maand blijft één tik weg.
9. Woorden: "Alleen app" wordt "Alleen in de app", "Print week" wordt "Week afdrukken", "Weg" wordt "Weggooien", "Concepten" blijft, "Project" krijgt een korte uitleg, en in de app staat nergens "Claude".
10. Schoolnieuws: onderwerp en afzender van de mail mogen bij elke samenvatting getoond worden (alleen aan jullie twee zichtbaar). Is het onderwerp niet opgeslagen, dan tonen we afzender en datum.

## Amendment A1 (2026-11-30): Loui's wall shows all his confirmed tests

> **Superseded (2026-12-01, at merge into main):** the wall this amendment changed ("Hele gezin / Alleen Loui" links, `selectLouiExtras`, Meer → Wandscherm hint) was replaced by HC-37 rev 2 and HC-40 (docs/specs/wallboard-my-week.md, docs/specs/wallboard-both-kids.md). HC-37 rev 2 criterion 25 covers the intent: a kid's wall shows all their confirmed tests, cockpit included. The A1 wall tests (wall-loui.ui.test.ts) were dropped with the code they tested.
Status: approved · 2026-11-30 · by user in chat ("Ok progress and implement"; practise moments follow the test rule). Effort: S.

**Problem.** Criterion 38 is built (`selectLouiExtras`) but only shows tests with visibility "family". Tests almost always have "cockpit" (UI: "Alleen in de app"): triage creates mail dates as cockpit, + Plan defaults "toets" to cockpit, accepting in Controleren keeps it. So the "Alleen Loui" wall is in practice empty of tests.

**Decision (Dan, 2026-11-30):** "kies Optie B – Loui's eigen link toont al zijn bevestigde toetsen, ook als ze op "Alleen in de app" staan. De wand werkt dan vanzelf. De link "Hele gezin" verandert niet."

**Changes:** on an "Alleen Loui" link only, the visibility filter is dropped for Loui's confirmed tests and for practise cards linked to such a test. **Does not change:** the "Hele gezin" link and its next dates; calendar invites; visibility values in the data; revoke and rate limiting. Still true: other kids' data never on Loui's link; only confirmed tests (proposed stay off); titles and dates only (no notes, no mail content, no ids).

**Criterion 38 (revised).** Given an "Alleen Loui" link, then the wall shows his next dates (family-visible, as before) and, in addition, all his confirmed upcoming tests whatever their visibility, and this week's open practise moments linked to such a test. A "Hele gezin" link shows next dates as today.

**New criteria**
- A1.1 Given a confirmed Loui test with visibility "cockpit", then it appears on an "Alleen Loui" link.
- A1.2 Given that same test, then it does NOT appear on a "Hele gezin" link.
- A1.3 Given a test of Edial (or any other kid), whatever its visibility, then it never appears on Loui's link.
- A1.4 Given a Loui test still "proposed" (unconfirmed), then it does not appear on Loui's link.
- A1.5 Given a Loui date with visibility "work", or a date that is not a test and not family-visible, then it does not appear.
- A1.6 Given a practise card due this week, not done, linked to a confirmed Loui test of any visibility, then it shows on Loui's link; a card without a linked test, or linked to a proposed or other kid's test, does not.
- A1.7 Given the Loui wall response, then it holds only title, day/time and (for practise) due day: no notes, ids, owners or mail text.

**Practise moments (proposed default):** same rule as the tests: shown when the linked test is Loui's and confirmed, regardless of visibility; unlinked cards stay excluded.

**UI honesty.** "Alleen in de app" is no longer literally true for Loui's tests. Smallest fix: one hint line in Meer → Wandscherm when choosing "Alleen Loui": "Deze link toont ook Loui's toetsen en oefenmomenten, ook die op "Alleen in de app" staan." Criterion: A1.8 Given I pick "Alleen Loui" in Meer → Wandscherm, then that hint shows; for "Hele gezin" it does not.

**Policy check.** docs/decisions/0003-threat-model.md T8 says the wall response carries "only title, day, kind and first name: no cards, owners, summaries or addresses". Criterion 38 as built already shows practise card titles, so T8 is already out of date; this amendment widens it further (cockpit-visibility tests). The model also says Loui's link is "his things only" (open question in GOAL.md) and first names are allowed on the wall. No conflict with docs/policies/security.md (it has no wall rule) or GOAL.md, but T8 needs a one-line update (on approval: "Loui link adds his confirmed tests and this week's practise card titles, any visibility; same token, read-only, revocable").

**Dependency.** Until TD-055 is solved (confident mail dates stay "proposed"), this only helps tests entered via + Plan or accepted in Controleren. Recommend TD-046 as its own PRD, not part of A1.

**Open question for Dan (default applies):** practise moments follow the test rule (see above). Default: yes.
