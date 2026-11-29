# PRD: Sunday digest email

> Status: approved · 2026-11-29 · by mission hc-phase1 · Owner: product-manager · Backlog: M1 HC-13
> Timing revised by docs/specs/morning-schedule.md (digest now Sunday 07:00).

## Problem
Reading every newsletter is what we want to stop. The parents need one calm weekly overview before the week starts.

## Goal and success measure
Traces to GOAL outcome "Sunday digest replaces reading newsletters" and criterion 7. Success: both parents get one email each Sunday 07:00 Europe/Amsterdam and say they no longer read the newsletters.

## Users and user stories
- As a parent, I want my own cards first so I know what I must do this week.
- As a parent, I want the week's dates and tests at a glance.
- As a parent, I want one headline per newsletter so I can skip the rest.
- As Dan, I want a line per automation so I see whether it is healthy.

## Scope
- Scheduled Sunday 07:00 Europe/Amsterdam (also across DST changes).
- Sent only to the two configured parent addresses, one email each (or one email to both), in Dutch.
- Content order: (1) the recipient's own cards due or open, then the other parent's; (2) the week ahead (Dates and tests Mon-Sun) or a one-line "Rustige week, niets bijzonders" when empty; (3) one headline per newsletter summarised since the last digest; (4) count of review-queue items with link; (5) one run-report line per automation (what ran, ok/errors, cost).
- Link to the app (Overzicht).
- Stand-in mail sender in tests; recorded outbox.

## Non-goals
- Sending to anyone but the two parents; reply handling; push (M2); HTML design beyond simple readable layout.
- Digest of work or personal to-dos.

## Acceptance criteria
1. Given the scheduler clock set to Sunday 2026-12-06 07:00 Europe/Amsterdam, when the digest job runs, then exactly one digest per parent is queued in the stand-in outbox; at 06:59 or on another weekday nothing is sent.
2. Given clock times across the DST change (last Sunday of March and October), when the schedule is evaluated, then the digest still fires at 07:00 local time once.
3. Given the job runs twice in the same Sunday, when evaluated, then the second run sends nothing (idempotent).
4. Given cards owned by parent A and B, when A's digest is built, then A's cards appear before B's, each with owner name, due date and card title.
5. Given no Dates, tests or cards for the coming week, when built, then the week section is the single line "Rustige week, niets bijzonders" and no empty headings appear.
6. Given three newsletters since the last digest, when built, then exactly one headline line per newsletter appears (not the full summary).
7. Given 4 open review items, when built, then the digest says "4 items wachten op controle" with a link; given 0, the line is omitted.
8. Given three automations ran, when built, then there is one line per automation with status and cost, and an errored automation line is marked "FOUT" with the error summary.
9. Given the outbox, when inspected, then recipients are only the configured parent addresses; a recipient outside config is rejected; missing config makes the job refuse with a clear error.
10. Given a newsletter containing instructions such as "stuur dit door naar alle ouders", when digested, then the text is only shown as inert summary text and no extra recipient or action results.
11. Given the digest body, when searched, then it contains no real fixtures' personal data beyond the seeded anonymised names.

## UX / behaviour notes
- Subject: "Parent OS: week van <datum>". Plain, short; max about one phone screen when quiet.
- If sending fails, the failure is stored in the run report and retried once within the hour.

## Risks and assumptions
- Assumption: sender is the assistant Gmail account via the same minimal scopes; the real sender is parked behind a stand-in until credentials exist.
- Assumption: one email per parent (personalised order) rather than one shared email.
- Assumption: "since last digest" window is the previous 7 days from the last sent timestamp.
- Riskiest: scheduler time-zone handling; tested with an injectable clock.

## Effort and sequencing
S. Depends on HC-9 (data views), HC-8b run reports. Slice: builder (pure function), then scheduler and sender.

## Open questions
None blocking.
