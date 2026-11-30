# PRD: Schema, Schoolnieuws and Things to do as top tabs

> Status: draft · Owner: product-manager · Backlog: not yet added (proposed: M6, three slices) · Revises: docs/specs/uitjes-ideas.md (approved 2026-11-30), see Non-goals

## Problem
Dan (parent, Dutch UI) wants Schema, Schoolnieuws and Uitjes one tap away, not behind Meer. His words: "maak schema een tab in boven menu toon altijd alle dagen van de week dus vul ook in school etc / maak schoolnieuws ook een boven tab / Zelfde voor uitjes, noem het things to do. Zorg dat uitjes altijd de link hebben naar de source data (dus bijv een museum pagina). Sta toe om een uitje als agenda event toe te voegen".

What Schema shows today (src/features/schedule/ui/index.tsx, ADR 0014, migration 0019): only a list per kid of the stored entries, each with weekday, time or day part and validity. There is no week view, so empty weekdays simply do not appear. Weekdays are missing because only four seeds exist (Loui: BSO Hoenstraat Mon, BSO CompaNanny Wed, Karate Sat; Edial: Judo Sat). School is missing because it is not data anywhere: no entry for school hours exists, and the only trace is the label "middag (na school)". It must be entered; the existing "+ Afspraak" form can do it (weekday, from-to, "Niet in schoolvakanties").

Uitjes today (src/features/uitjes): one free-form Markdown brief rendered as-is; no per-idea structure, no calendar action. Plan sheet today (src/features/plan/domain/plan.ts): has type "uitje" but the request body has no notes/description field, so a link cannot be stored with the event yet.

## Goal and success measure
Faster daily use of the three sections by both parents; traces to GOAL.md "family overview at a glance". Success: Dan opens Schema and sees Mon to Sun for each kid without scrolling past empty explanation; every idea has a visible source link or an explicit "geen link"; a Things to do idea becomes an agenda event in two taps plus a confirm.

## Users and user stories
- As a parent, I want Schema on the top bar showing all seven days so I can see which days are free and where school and BSO sit.
- As a parent, I want Schoolnieuws on the top bar so I can read it without opening Meer.
- As a parent, I want each idea to link to its source (e.g. a museum page) so I can check opening times and prices.
- As a parent, I want to add an idea to the agenda from the idea itself, with confirmation, so nothing lands in a calendar by surprise.

## Scope
Three independently shippable slices. Tab order after all three: Overzicht, Kalender, Schema, Toetsen, Taken, Schoolnieuws, Things to do, Meer.

**Slice 1 (M): Schema tab, always seven days.** Move Schema from Meer to a top tab. Show this week Monday to Sunday, per kid, each day listing its occurrences (school, BSO, sports); a day without any shows "Niets gepland". The current entry list with Wijzig, Beëindig and "+ Afspraak" stays below the week (editing is unchanged). School hours are entered as normal entries titled "School" with "Niet in schoolvakanties" on, via the existing form (open question 1). Recommendation on shape: week of the current week only, no stepping, to keep it small.

**Slice 2 (S): Schoolnieuws tab.** Same content as today's Meer section, now a top tab; removed from the Meer list.

**Slice 3 (M): Things to do tab.** Rename Uitjes to "Things to do", top tab, removed from Meer. Each Markdown list item (bullet or numbered) is rendered as an idea card: title text, source link shown as a clear "Bron" link (first http/https link in the item), or a visible "geen link" marker. A "+ Agenda" button opens the Plan sheet prefilled with title, type Uitje, the link in the notes, and the date when one can be read from the item (Dutch "za 12 dec" or ISO date); otherwise the date stays empty for Dan to choose. Dan confirms before saving. Text outside list items (headings, paragraphs) renders as today. Needs a small, optional notes field on the Plan sheet and its event (open question 3). Suggested line for Dan's own weekly Claude task, to be pasted by him: "Zet bij elk uitje een regel met de datum (als die er is) en de directe link naar de bron (museum- of organisatiepagina) in Markdown-linkvorm. Geen uitje zonder link."

**Phone (all slices).** Today the five tabs sit in a bottom bar (HC-33, src/ui/chrome.tsx). Eight tabs at 360 px is about 45 px each: too small for the 44 px tap rule. Recommendation: on phone, one horizontally scrollable tab row, 44 px targets, the active tab scrolled into view, a faded edge as scroll hint; on tablet and laptop all eight show. Alternative rejected: keeping the three under Meer on phone, since that is the problem Dan is describing.

**Deep links.** The section ids "schema", "schoolnieuws" and "uitjes" keep working: opening one (week link to Schema, `onOpenSection`, agenda links) switches to the matching top tab.

## Non-goals
- Revision of docs/specs/uitjes-ideas.md: its non-goals "never in calendars" and "no per-idea parsing" are reversed, narrowly: items are recognised as list items only, and a calendar event is created only after Dan's explicit confirm in the Plan sheet. Everything else of that PRD stands (safe Markdown subset, http/https only).
- No automatic calendar creation, no scraping, no looking up links (the app cannot invent them).
- No change to Dan's Drive task from the app.
- No redesign of section content beyond the above; no week stepping in Schema in this PRD.

## Acceptance criteria
Slice 1
1. Given any week, when I open the Schema tab, then Maandag to Zondag all show for each kid, in that order.
2. Given a day with no occurrence for a kid, then that day shows "Niets gepland".
3. Given a School entry (Mon-Fri 08:30-14:00, not in school holidays) and a school holiday day, then school shows on normal days and not on the holiday day.
4. Given the seeded BSO, Karate and Judo entries, then they show on their weekdays, and BSO is absent 24 Dec to 1 Jan.
5. Given the week view, when I add, change or end an entry, then the week updates after save.
6. Given the top bar, then Schema sits there and is no longer listed in Meer; the Loui week link to Schema opens this tab.

Slice 2
7. Given the top bar, when I tap Schoolnieuws, then the archive shows exactly as in Meer today, and Meer no longer lists it.
8. Given an agenda or deep link to "schoolnieuws" (including a focused item), then the Schoolnieuws tab opens.

Slice 3
9. Given a brief with list items, then each item shows as a card; an item with an http/https link shows it as a link "Bron" that opens in a new tab with `rel="noopener noreferrer"`.
10. Given an item without a valid http/https link, then it shows "geen link"; javascript: and other schemes never become links.
11. Given an item, when I tap "+ Agenda", then the Plan sheet opens with the title, type Uitje, the link in the notes, and the date if the item has one; nothing is saved until I confirm.
12. Given I confirm, then the event exists on the family layer exactly as any Uitje from + Plan, and its notes contain the link; given I cancel, nothing is created.
13. Given a brief without list items, or none at all, then it renders as before or shows the existing empty text; no error.
14. Given the tab is labelled "Things to do" and the old "uitjes" deep link, then it opens this tab.

Phone (each slice, for the tabs it adds)
15. Given 360 px width, then all tabs are reachable by scrolling the tab row, with 44 px tap areas, no horizontal page scroll, and the active tab is visible.

## UX / behaviour notes
Empty Schema (no entries): the seven days still show, each "Niets gepland", plus a hint to add School. A date read from an idea that is already past still opens the sheet; Dan decides. Dutch UI; "Things to do" is English by Dan's choice.

## Risks and assumptions
- Riskiest: the free-form file may not hold links or dates in a form the app can read, so many cards show "geen link"/no date. Cheap test: build slice 3 against the real current brief first. The marker plus the prompt line is the mitigation.
- Assumption: school hours are the same every weekday per kid unless Dan says otherwise (question 1).
- Plan notes field touches the event storage and calendar sync; it needs an architect check (ADR if the schema changes).

## Effort and sequencing
Slice 1 M, slice 2 S, slice 3 M (plus the notes field, small). Value lane. Order by value over effort and risk: 2 (cheapest, proves the tab and deep-link mechanism and the phone tab row), then 1, then 3 (riskiest, depends on question 3 and the real brief).

## Open questions
1. School times: which hours per kid, and do they differ per weekday (e.g. Wednesday short)? Recommendation: Dan gives the times once; they are entered as "School" entries, off in school holidays. The app cannot guess them.
2. Phone tabs: scrollable single row (recommended) or only five bottom tabs with the other three under Meer?
3. Allow a small optional "Notities" field on the Plan sheet (and in the calendar event description) to hold the link? Recommendation: yes; without it the link cannot travel with the event.
