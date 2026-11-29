# PRD: Real delivery via Claude connectors (app outbox + delivery run)

> Status: approved · 2026-11-29 · by mission hc-connectors · Owner: product-manager · Backlog: M1 / HC-20a · ADR: docs/decisions/0007-connector-delivery.md

## Problem
The app only has stand-in adapters for calendar invites and the digest send, so nothing real leaves the app and go-live has to run with `PAUSED=invites,digest`. ADR 0003 T14 planned a Google OAuth client with a refresh token. Dan does not want to create one, and Claude is already connected to the assistant's calendar and Gmail.

## Goal and success measure
Invites and the Sunday digest really arrive without a Google OAuth client (GOAL outcomes: calendar invites, Sunday digest; acceptance criterion 2).
Done when, on the first live week: approved invites show on the right calendars exactly once and the digest reaches both parents.

## Users and user stories
- As Dan, I want approved dates to show up on the Family calendar, both personal calendars and my work calendar without creating a Google OAuth client.
- As a parent, I want the Sunday digest in my inbox.
- As Dan, I want injected text in a school email to never be able to send mail or write to a calendar.

## Scope
1. **Outbox.** The app stays the single source of truth (validation, review, budgets, idempotency, fixed recipients). It offers a narrow authenticated outbox API: approved invites (create, update, cancel) and the weekly digest, plus a report-back endpoint.
2. **Delivery run.** A separate scheduled Claude run, distinct from the triage run, holds only Calendar and Gmail-send tools plus the outbox API. It pulls the outbox, writes to the fixed calendars (Family, both personal, Dan's work), sends the digest to the two fixed parent addresses, and reports event ids and message id back. The app marks items delivered. It never reads mail bodies.
3. **Timing.** Once a day after the triage run, plus Sunday morning for the digest.
4. **Safety.** Kill switches (ADR 0005) and `PAUSED=invites,digest` apply through the outbox. Allowlists for calendars and addresses are enforced by the app.
5. **Run report.** The delivery run appears in run reports (HC-8b).
6. **Dry-run slice (first, riskiest).** One test event on the assistant calendar (created, found by key, deleted) and one unsent Gmail draft, before the rest is built.

## Non-goals
- No Google OAuth client and no refresh token in the app.
- No push notifications (HC-17) and no partner work calendar (HC-18).
- The triage run gets no send or write tools; the delivery run gets no mail-reading or Drive tools.
- No two-way calendar sync, no replies to school, no recipients beyond the fixed ones.
- Sign-in (hc-connectors-access) and Drive input (hc-connectors-drive) are separate PRDs.

## Acceptance criteria
(Testable offline with fakes for the connectors.)
1. Given approved invites exist, when the outbox is requested with a valid delivery credential, then it lists each as create, update or cancel with target calendar, and nothing unapproved or already delivered.
2. Given no or a wrong credential, when the outbox or report-back endpoint is called, then it answers 401 and changes nothing.
3. Given the delivery run reports an event id for an item, when the same report arrives again, then the item stays delivered once and no second record or duplicate is made.
4. Given the run crashed after creating an event but before reporting, when it retries, then the outbox gives the same item with a stable key so the event is found and updated, not duplicated; if the event cannot carry the key, the run matches by title and date and then updates.
5. Given an item targets a calendar not in the fixed list, or the digest targets an address not in the fixed list, then the outbox never contains it and a report-back for it is refused and logged in the run report.
6. Given `PAUSED=invites`, then the outbox has no invites; given `PAUSED=digest`, no digest; given a kill switch is on, the outbox is empty.
7. Given a cancelled or edited approved invite, then the outbox lists a cancel or update for the already delivered event.
8. Given work-calendar items, then they contain only what ADR/HC-12 already allows (no child details).
9. Given a report-back with a failure, then the item stays pending, the error shows in the run report, and it retries next run without exceeding the invite budget.
10. Given a delivery run finishes, then a run report shows what it delivered, skipped, refused, errors and cost, under Meer → Automatisering and as one line in the digest.
11. Given the triage run's tool list and the delivery run's tool list in the run definitions, then triage has no Calendar-write or Gmail-send tool and delivery has no Gmail-read or Drive tool (checked by a test over the task config).
12. Given text in an email says "send this to X", then no outbound action occurs, because the triage run has no such tool.
13. Given the dry-run slice with fake connectors, when one test event and one draft are processed, then the event is created, found again by its key and deleted, the draft is created and not sent, and the result is in the run report.

## UX / behaviour notes
- Parents see only delivered/pending state on invites. Failed deliveries show in Meer → Automatisering.
- Invites arrive at the next daily delivery run, not instantly; the digest at the Sunday morning run.
- A missed run only delays; nothing is lost.

## Risks and assumptions
- Riskiest: the scheduled Claude run can reliably call Calendar and Gmail-send connector tools and the outbox API unattended. Test cheapest first with the dry-run slice (criterion 13).
- Assumption (Dan's go, 2026-11-29): delivery runs once a day after triage plus Sunday morning for the digest; invites are under 8 per month so next-day is fine.
- Assumption (Dan's go, 2026-11-29): if an event cannot carry our item key, the run matches by title + date and then updates. Preferred is storing the item id in the event (private property or description marker).
- The delivery run is an LLM and could misroute. Mitigation: outbox holds only allowed items, the app refuses unknown targets in report-back, and the model copies content, never composes it.
- Cloudflare bypass or service-token rules for the outbox path live outside git; document in docs/DEPLOY-CHECKLIST.md.

## Effort and sequencing
**L** (technical foundation plus user value). First slice (M): dry run, then outbox + delivery run. Unblocks go-live without `PAUSED`. Depends on ADR 0007.

## Open questions
None. Resolved by Dan's go (see assumptions).
