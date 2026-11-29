# PRD: Invites to Dan's work calendar

> Status: approved · 2026-11-29 · by mission hc-phase1b · Owner: product-manager · Backlog: M1 HC-12

## Problem
Dan's team should see when he is off (study days, school holidays) and when he is busy at school events in office hours, without any child detail. HC-11 (Family and personal invites) is done; the work-calendar part of docs/specs/hc-phase1-invites.md was not finished and is carried over here. The original PRD stays the reference for the rest (publisher, budget, config).

## Goal and success measure
Traces to GOAL outcome 3 and criterion 2. Success: fewer than 3 work invites per month outside holiday periods; zero child details in work invites.

## Users and user stories
- As Dan, I want study days and school holidays on my work calendar as free, with neutral titles.
- As Dan, I want events I attend in office hours as busy, and nothing for events my partner attends.

## Scope
- Work-invite targets in `src/features/invites/domain/targets.ts`: `workFreeTarget` per study day and per holiday period (one event per period, not per day); `workBusyTarget` for attended events in office hours.
- A busy target exists only when the "Wie gaat er?" card with `system_key` `attend|<dateId>` is owned by Dan. No migration.
- Neutral titles from the fixed set ("Vrij: studiedag", "Afspraak"); no child name, group or school.
- Work invites go only to the configured work address; publisher, idempotence, update/cancel and budget rules as in the original PRD.
- Existing acceptance tests may exist at `tests/acceptance/hc-phase1-invites/work-calendar.test.ts`; extend or make them pass rather than duplicate.

## Non-goals
- Partner work calendar (HC-18); reading calendars; real Google adapter (stand-in only); changing Family or personal invites.

## Acceptance criteria
Original criteria 4-7 apply unchanged, plus the work parts of 8, 10-13 of docs/specs/hc-phase1-invites.md:
1. Given a study day, when published, then the work adapter receives one event for the work address, marked free, with a neutral title containing no child name, group or school.
2. Given a school holiday period, when published, then exactly one free all-day event covers the period.
3. Given an attended event at 10:00 on a weekday with a "Wie gaat er?" card (`attend|<dateId>`) owned by Dan, when published, then the work address gets a busy event with a neutral title.
4. Given the same card owned by the partner or no owner, when published, then the work address gets nothing.
5. Given an attended event at 19:00 or on a weekend, when published, then no work invite is created.
6. Given a published work event whose Date moves or is cancelled, when the publisher runs, then the event is updated or cancelled via the stored id, with no duplicate.
7. Given any run, when it repeats, then no new work event is created (idempotent); a failure on one work invite does not block others and only it is retried.
8. Given a to-do or test, when published, then no work event exists.
9. Given a work invite, when inspected, then the recipient equals the configured work address only (others rejected), and no address appears in repo or logs.

## Risks and assumptions
- Riskiest: leaking child detail or busy-blocking Dan wrongly. Mitigation: fixed title set, owner gate, tests above.
- Assumption: office hours stay 08:30-17:30 Mon-Fri, configurable (original assumption).
- Assumption: no card or an unowned card counts as "not Dan".
- Assumption: work targets run on already approved Dates only (original rule).
- Assumption: past Dates are not sent.

## Size
S. Depends on HC-11 (publisher, adapter).

## Open questions
None blocking.
