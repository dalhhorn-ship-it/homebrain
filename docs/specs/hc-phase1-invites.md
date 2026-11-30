# PRD: Calendar invites (Family master, personal and work calendars)

> Status: approved · 2026-11-29 · by mission hc-phase1 · Owner: product-manager · Backlog: M1 HC-11, HC-12

## Problem
Fixed school dates must be on the parents' own calendars, or they are missed, but too many invites cause noise and work calendars must not leak child details.

## Goal and success measure
Traces to GOAL outcome 2 and 3 and acceptance criterion 2. Success: fewer than 8 new invites per month on average to the family, fewer than 3 per month to work calendars outside holiday periods; zero child details in work invites.

## Users and user stories
- As a parent, I want fixed dates in my personal Gmail calendar so I see them in my normal calendar.
- As Dan, I want only study days, school holidays (free) and events I attend in office hours (busy) on my work calendar, with neutral titles.
- As a parent, I want a Family calendar I can open as master copy.
- As a parent, I want moved or cancelled dates to update my calendar so nothing stale remains.

## Scope
- Family calendar owned by the assistant account is the master. Each calendar-level Date (study day, holiday, birthday, family event, school event we attend) is written there and sent as an invite to both parents' personal Gmail addresses.
- Work-level Dates go to Dan's work address only: study days and school holidays as **free**; school events we attend that fall in office hours as **busy**, sent only to the owner of the "Who's going?" card for that event. Titles are neutral ("Vrij: studiedag", "Afspraak"), with no child name, group or school detail.
- Move or cancel of a Date updates or cancels the existing invites (no duplicates).
- The app is the single writer of calendar events. Triage output creates Dates in the database; a separate publisher turns approved Dates into invites. Items in the review queue are not published until approved.
- Noise budget: the publisher tracks invites per month and reports it in Meer -> Automatisering; exceeding the budget (8 family / 3 work) raises a review item rather than stopping.
- All addresses (two parents, work) are configuration/secrets, never in the repo or fixtures.
- Tests and to-dos never become events.

## Non-goals
- Partner work calendar (M2); reading any calendar; two-way sync; editing events made by hand in Google.
- Sending invites to anyone besides the configured addresses; replying to school.
- Creating real Google calendars or sending real invites in this mission (stand-in adapter only; real adapter is parked until accounts exist).

## Acceptance criteria
1. Given an approved calendar-level Date and the stand-in calendar adapter, when the publisher runs, then one event exists in the Family calendar and invites are recorded for exactly the two configured parent addresses.
2. Given the same Date, when the publisher runs again, then no new event or invite is created (idempotent).
3. Given a Date with status in the review queue (not approved), when the publisher runs, then nothing is sent.
4. Given a study day, when published, then the work adapter receives one event for Dan's work address marked free with a neutral title containing no child name, group name or school name.
5. Given a school holiday period, when published, then one free all-day event per period (not per day) goes to the work address.
6. Given a school event we attend, starting 10:00 on a weekday, with a "Who's going?" card owned by Dan, when published, then Dan's work address gets a busy event with neutral title; given the owner is the partner, then Dan's work address gets nothing.
7. Given an attended event outside office hours (e.g. 19:00 or weekend), when published, then no work invite is created.
8. Given a Date that is moved or cancelled, when the publisher runs, then the Family event and all invites are updated or cancelled using the stored event ids, and no duplicate remains.
9. Given a test or a to-do card, when published, then no event is created anywhere.
10. Given a month with 9 family invites or 3 work invites already sent, when another would be sent, then it is still delivered per rule but a review item "ruisbudget overschreden" is raised and shown in Meer; the counts appear in Automatisering.
11. Given the repo, fixtures and logs, when searched, then no real email address or child name from real data appears; configured addresses are read from environment only and missing config makes the publisher refuse to run with a clear error.
12. Given the publisher, when it runs, then it sends only to configured addresses (a recipient not in config is rejected in tests), and Gmail/Calendar scopes used are the minimum list in the threat model.
13. Given a failure on one invite, when the publisher runs, then other Dates still publish, the failure is recorded in the run report, and the next run retries only the failed one.

## UX / behaviour notes
- Meer -> Automatisering shows "Uitnodigingen: verstuurd, bijgewerkt, geannuleerd, mislukt" per run and month-to-date budget.
- Work titles are chosen from a fixed neutral set.
- A Date shows in the app whether its invite is pending, sent or failed.

## Risks and assumptions
- Riskiest: real Google behaviour (invite updates, free/busy transparency, attendee responses) differs from the stand-in. Mitigation: stand-in adapter implements the same interface; real adapter is parked with a note and a manual test script for Dan.
- Assumption: office hours default 08:30-17:30 Mon-Fri, configurable.
- Assumption: parents get the same invite for the same Date (not per child).
- Assumption: noise budget is a monitor, not a hard block.
- Assumption: "Who's going?" card exists per attended event (created by triage).

## Effort and sequencing
M (HC-11) + S (HC-12). Depends on HC-8 (approved Dates). Slices: adapter interface + Family master; personal invites with update/cancel; work rules; budget report.

## Open questions
None blocking. Dan's real addresses and partner's work calendar (M2) are open for later.

> HC-23 update: the calendar-level kinds are now configurable per calendar in Meer -> Instellingen -> Agenda (table `calendar_settings`, migration 0022); defaults equal the former fixed list. Personal rows (Dan, Partner) are stored and shown but only take effect once personal delivery targets exist. Unticking never cancels invites already sent.
