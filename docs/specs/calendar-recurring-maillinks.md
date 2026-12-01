# PRD: Calendar holidays, Schema (weekly appointments), Loui's week, "Open mail" links

> Status: approved · 2026-11-30 · by user in chat ("ok bouw") · Owner: product-manager · Backlog: M5 / HC-28 · Revised 2026-11-30 (Schema replaces "recurring activity"; Loui's week added)

> Decision: [0014 — Schema (weekly appointments) model](../decisions/0014-schedule-model.md).

## Problem
Dan (2026-11-30) misses four things. School holidays are not visible in Kalender/Overzicht. The boys' fixed weekly appointments (BSO, karate, judo) exist nowhere because the model has only single/ranged Dates (src/core/model.ts). Loui's week (src/features/loui-week, docs/specs/hc-phase1b-loui.md) shows only "Geen toetsen of afspraken deze week" when empty, and a practise card due Sat 5 Dec for a test on Mon 7 Dec did not show in the week of 30-11. Important items carry no way back to the original mail.

## Goal and success measure
Parents and Loui see holidays, fixed routines, school days and practise moments at a glance, and can open the source mail (GOAL: one calm, trustworthy overview). Success: Dan sees all four in the live app without asking where things are, and edits a Schema entry himself.

## Users and user stories
- As a parent, I want holiday days tinted so I see free weeks immediately.
- As a parent, I want fixed weekly appointments per kid, with an end date, that I can add/edit/end myself.
- As Loui (9), I want to see my whole week, ma-zo, printed on one page, with school, sport, BSO, tests and things to bring.
- As a parent, I want an "Open mail" link on important items to read the original.

## Scope
**A. Holiday tint.** Every day inside a Date of kind `holiday` or `study_day` gets a distinct background tint in Kalender and Overzicht agenda; name once per span (first visible day in the view). Light/dark, contrast >= 4.5:1.

**B. Schema.** New table `schedule_entries` (migration `0019_schedule.sql`): kid, title, place (optional), weekday, either start+end time or day part (`ochtend`/`middag`/`hele dag`), valid_from, valid_until (nullable = open-ended), `skip_school_holidays` (bool, default false). Occurrences are generated for display only, never stored per day. API under `/api/app/schedule` (list, create, update, delete/end), same auth as other app routes, zod-validated. UI: "Schema" screen at Meer -> Schema with a per-kid list and add/edit/end form, plus a link "Schema" from Loui's week. Occurrences show in Kalender, Overzicht agenda and Loui's week. Entries always show in holidays unless the entry's flag is on (all seeds: off; BSO also runs in holidays). Seeds (assumptions, editable in the app):
- BSO Hoenstraat, maandag, middag (na school), Loui, from 2026-11-30, open-ended
- BSO CompaNanny, woensdag, middag (na school), Loui, from 2026-11-30, open-ended
- Karate, zaterdag 09:45-10:45, Loui, from 2026-11-30, open-ended
- Judo, zaterdag 09:45-10:45, Edial, from 2026-11-30, until 2027-02-27

**C. Loui's week.** Seven days ma-zo always visible (rows/columns), also when empty. Each school day (ma-vr, not holiday/study day/national holiday) has a "School" line; on those days the holiday/study-day name replaces it. Then Loui's Schema entries, tests, practise moments (practise cards for his tests, shown on their due date) and things to bring. The existing "Print week" stays and fits one A4 page; type readable for a 9-year-old.

**D. Open mail link.** Items with a `mail` source link and marked important (Dates, Cards) show "Open mail" on agenda cards, kanban cards, inspector and review items: Gmail search `https://mail.google.com/mail/u/0/#search/rfc822msgid%3A<id>`. Needs `mailSchema` (src/features/triage/domain/triage.ts:56) and automation/triage/PROMPT.md to pass the RFC Message-ID, stored with source_links. Fallback for the 47 old mails: Gmail message id link labelled "Open mail (assistentaccount)". Mails in a forwarded attachment (`eml:<hash>`) use the carrying message's link, else none.

**E. Small UI defaults.** Taken opens on "Alles"; Toetsen grouped per kid.

## Non-goals
- Pushing Schema entries as calendar invites.
- Generic recurrence (rrule, monthly, per-date exceptions); a Schema entry is one weekday, one kid.
- Links for non-important items or backfilling RFC ids of old mails.
- Changing which kinds reach calendars (HC-23).
- School hours/timetable per day, lesson-level schedule, bring-list automation beyond existing data.
- Child surnames anywhere in data, UI, or docs.

## Acceptance criteria
1. Given a holiday Date 2026-12-19..2027-01-03, when Kalender shows December, then days 19..31 have the holiday tint (distinct from normal, weekend, today) and the name appears once for the span in that view.
2. Given a `study_day` Date, when shown in Kalender or Overzicht, then that day has a tint and name.
3. Given dark mode, when a tinted day renders, then day number and name have contrast >= 4.5:1 (unit test on palette tokens, both themes).
4. Given the Overzicht agenda, when a day falls in a holiday, then its row carries the same tint and the span name once.
5. Given the migration is applied, when the Schema list loads, then the four seeds exist with the values above.
6. Given a valid create/update POST/PUT to `/api/app/schedule` by a signed-in parent, then it is stored and listed; given an unauthenticated request, then 401; given invalid input (no time and no day part, both given, valid_until before valid_from, unknown kid, weekday outside 1-7), then 400 and nothing stored.
7. Given the Schema screen, when a parent adds, edits, or ends an entry (sets valid_until) and saves, then the list and all views reflect it on reload; entries are grouped per kid; open-ended shows "doorlopend", otherwise "t/m <date>".
8. Given the seeds, when Kalender shows Saturday 2027-01-09, then Karate (Loui) and Judo (Edial) appear at 09:45-10:45; on 2027-03-06 only Karate; 2027-02-27 still shows Judo.
9. Given the BSO seeds, when Kalender shows Monday 2026-12-07, then "BSO Hoenstraat - middag (na school)" shows for Loui; on Wednesday "BSO CompaNanny"; before 2026-11-30 neither.
10. Given an entry with `skip_school_holidays` on, when its weekday falls inside a holiday, then it does not show; with the flag off (default) it shows.
11. Given the Overzicht agenda for the next 7 days, when it contains Schema occurrences, then they show in time order with other items (day-part entries after timed ones on the same day).
12. Given Loui's week with no tests or appointments, when it renders, then ma-zo all show as separate days and weekdays show "School"; no bare "Geen ..." empty state replaces the week.
13. Given a week containing a holiday Date, study day, or national holiday on a weekday, when Loui's week renders, then that day shows its name instead of "School" and carries the holiday tint.
14. Given a practise card of one of Loui's tests due Sat 2026-12-05 (test Mon 2026-12-07), when Loui's week for 2026-11-30..12-06 renders, then the card shows on Saturday; and when the week 12-07..12-13 renders, the test shows on Monday. (Regression for the live miss.)
15. Given Loui's Schema entries, when his week renders, then they show on their day (sport with time, BSO as "middag (na school)"); Edial's entries never show there.
16. Given Loui's week, when "Print week" is used, then the print layout is one A4 page (portrait or landscape) with all 7 days, no clipped content, font size >= 12pt body (checked by print stylesheet test or snapshot).
17. Given an important Date or Card with a `mail` source link whose RFC Message-ID is stored, when its agenda card, kanban card, inspector, or review item renders, then an "Open mail" anchor has href exactly the rfc822msgid URL (id URL-encoded), new tab, rel noopener.
18. Given an item whose source link has only a Gmail message id, then the anchor points to the assistant-account link and its label says so.
19. Given an item with no mail source link, or not important, then no "Open mail" element exists.
20. Given a triage POST with `rfcMessageId`, when processed, then it is stored and returned by the items API; without it, it still validates. A malformed id (spaces, > 300 chars, non-printable) is rejected or dropped, never injected into a URL.
21. Given the triage prompt fixture, when run, then the mail input includes the RFC Message-ID header value.
22. Given a mail-derived URL in text (ADR 0003 T2), when sanitising, then URL stripping still holds; the link is built by the app.
23. Given the Taken tab opens fresh, then scope "Alles" is selected and all cards show (was "Mijn taken" in docs/specs/ipad-kanban-board.md).
24. Given tests for more than one kid, when Toetsen renders, then they are grouped under a heading per kid (name, kid colour) in date order; a test without a kid sits under "Onbekend kind" with a prompt to pick one.
25. Given Loui's week for week W, when it renders (screen and print), then below the 7 days a block "Binnenkort" lists Loui's important items in the 2 weeks after W (tests, deadline Dates, and cards with a due date that are linked to a test or marked deadline), each with weekday + date and title, in date order; empty block shows "Niets belangrijks de 2 weken erna" (Dan, 2026-11-30). The print still fits one A4 page (the block is capped at 6 items, then "+N meer").
26. Given a Wednesday school day, when Loui's week, Kalender or Overzicht renders it, then the school line reads "School (korte dag)".
27. Given a Schema entry, when a parent adds an exception period (from–until, e.g. 2026-12-24..2027-01-01 for BSO), then no occurrence shows on days inside it; the seeded BSO entries carry the exception 24 Dec–1 Jan of each year (assumption: CompaNanny closes 24 Dec 17:00; Dan can edit). Exception periods are editable on the Schema screen.
28. Given the kids Loui and Edial, when a parent opens Meer, then there is a week overview per kid ("Week van Loui", "Week van Edial"; one screen with a kid switcher, URL carries the kid) with the same content and print as criteria for Loui's week (7 days, School / school holiday line incl. short Wednesday, that kid's Schema entries, tests, practise moments, things to bring, "Binnenkort" 2 weeks ahead). Edial (Groep 1/2, cannot read yet) gets a small icon per line type (school, sport, BSO, toets, meenemen) next to the text, on screen and print (Dan, 2026-11-30). Existing links to Loui's week keep working.

## UX / behaviour notes
- UI is Dutch: "Schema", "Open mail", "Schoolvakantie", "Studiedag", "School", "niet in schoolvakanties".
- Tint is background only; do not rely on colour alone (name label present). Link on card footer, keyboard focusable.
- Loui's week: large day headings, icons optional, one line per item; empty days show a quiet "Niets bijzonders".

## Risks and assumptions
- Riskiest: Gmail connector exposing the RFC Message-ID to the triage run. Spike first with one real mail; if not, D ships fallback only.
- Assumption: seed times/dates above are Dan's words plus guesses (1 hour sessions, start 2026-11-30); Dan edits them in the Schema screen.
- Assumption: holiday import fix lands separately; this PRD only renders what is in Dates (school-day logic depends on it being correct).
- Assumption: Gmail deep links open in the signed-in default account (`/u/0/`).

## Effort and sequencing
L overall, three slices in order: (1) Schema data + API + screen (M; criteria 5-7, 10); (2) Loui's week + Schema occurrences in Kalender/Overzicht + holiday tints (M; criteria 1-4, 8-9, 11-16); (3) mail links + small UI defaults (M; criteria 17-24, spike first). Value lane.

## Answered questions (Dan, 2026-11-30)
1. School days show just "School" (no hours).
2. Wednesday is a short school day: Loui's week, Kalender and Overzicht show "School (korte dag)" on Wednesdays.
3. BSO runs in school holidays, except between Christmas and New Year. No invites for BSO (or any Schema entry).
