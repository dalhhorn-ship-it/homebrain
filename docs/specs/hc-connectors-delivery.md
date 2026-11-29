# PRD: Real delivery via Claude connectors, plus parent sign-in via Cloudflare Access

> Status: draft · Owner: product-manager · Backlog: M1 / HC-20 · ADR: docs/decisions/0007-connector-delivery.md (architect, in parallel)

## Problem
Today the app only has stand-in adapters for Google sign-in, calendar invites and the digest send, so nothing real leaves the app and go-live has to run with `PAUSED=invites,digest`. ADR 0003 T14 planned a Google OAuth client with a refresh token. Dan does not want to create one, and Claude is already connected to the assistant's calendar and Gmail, and can reach the Drive folder with input files.

## Goal and success measure
Invites and the Sunday digest really arrive, parents really sign in, and input files from Drive are picked up, with no Google OAuth client (GOAL outcomes: calendar invites, Sunday digest, app login for the two parents only; acceptance criteria 2 and 3).
Done when, on the first live week: approved invites show on the right calendars exactly once, the digest reaches both parents, and only the two parents get past the login.

## Users and user stories
- As Dan, I want approved dates to show up on the Family calendar, both personal calendars and my work calendar without me creating a Google OAuth client.
- As a parent, I want the Sunday digest in my inbox.
- As a parent, I want to sign in with my email and a one-time code, and nobody else can.
- As Dan, I want to drop a school PDF or file in the Drive folder and see it in the review queue like an email.
- As Dan, I want injected text in a school email to never be able to send mail or write to a calendar.

## Scope
1. **Outbox.** The app stays the single source of truth (validation, review, budgets, idempotency, fixed recipients). It offers a narrow authenticated outbox API: approved invites (create, update, cancel) and the weekly digest.
2. **Delivery run.** A separate scheduled Claude run, distinct from the triage run, holds only Calendar and Gmail-send tools plus the outbox API. It pulls the outbox, writes to the fixed calendars (Family, both personal, Dan's work), sends the digest to the two fixed parent addresses, and reports event ids and message id back. The app marks items delivered. It never reads mail bodies.
3. **Drive input.** The triage/import run reads the Drive input folder read-only and sends files through the existing import and triage path, with the same validation and review queue as mail.
4. **Sign-in.** Cloudflare Access in front of the app, allowlist of the two parents' emails, one-time PIN. The app verifies the Access token (signature, audience). The stand-in sign-in stays dev-only.
5. Kill switches (ADR 0005) and `PAUSED=invites,digest` still apply through the outbox. The delivery run appears in run reports (HC-8b).

## Non-goals
- No Google OAuth client and no refresh token in the app.
- No push notifications (HC-17) and no partner work calendar (HC-18).
- The triage run gets no send or write tools; the delivery run gets no mail-reading tools.
- No two-way calendar sync, no replies to school, no recipients beyond the fixed ones.
- No reading of the rest of Dan's Drive: one named input folder only.

## Acceptance criteria
(Testable offline with fakes for the connectors and for Access.)
1. Given approved invites exist, when the outbox is requested with a valid delivery credential, then it lists each as create, update or cancel with target calendar, and nothing unapproved or already delivered.
2. Given no or a wrong credential, when the outbox or report-back endpoint is called, then it answers 401 and changes nothing.
3. Given the delivery run reports an event id for an item, when the same report arrives again, then the item stays delivered once and no second record or duplicate is made.
4. Given the run crashed after creating an event but before reporting, when it retries, then the outbox gives the same item with a stable key so the event is found and updated, not duplicated.
5. Given an item targets a calendar not in the fixed list, or the digest targets an address not in the fixed list, then the outbox never contains it and a report-back for it is refused and logged in the run report.
6. Given `PAUSED=invites`, then the outbox has no invites; given `PAUSED=digest`, no digest; given a kill switch is on, the outbox is empty.
7. Given a cancelled or edited approved invite, then the outbox lists a cancel or update for the already delivered event.
8. Given work-calendar items, then they contain only what ADR/HC-12 already allows (no child details).
9. Given a report-back with a failure, then the item stays pending, the error shows in the run report, and it retries next run without exceeding the invite budget.
10. Given a delivery run finishes, then a run report shows what it delivered, skipped, refused, errors and cost, under Meer → Automatisering and as one line in the digest.
11. Given a file in the Drive input folder, when the import runs with a fake Drive, then it goes through the same validation and review queue as mail; the same file again yields nothing new.
12. Given a file outside the input folder or an unsupported type or oversize file, then it is skipped and noted in the run report.
13. Given a request with a valid Access token for an allowlisted parent, then the app signs them in; given a missing, expired, wrong-audience or badly signed token, or a non-allowlisted email, then 401/403.
14. Given `ENVIRONMENT=production`, when the stand-in sign-in is configured, then requests are refused (T15 stays).
15. Given the triage run's tool list and the delivery run's tool list in the run definitions, then triage has no Calendar-write or Gmail-send tool and delivery has no Gmail-read or Drive tool (checked by a test over the task config).
16. Given text in an email says "send this to X", then no outbound action occurs, because the triage run has no such tool.

## UX / behaviour notes
- Parents see nothing new in the app except sign-in by emailed code and delivered/pending state on invites. Failed deliveries show in Meer → Automatisering.
- Delay: invites arrive at the next delivery run, not instantly. Digest goes out at the Sunday run.
- A missed run only delays; nothing is lost.

## Risks and assumptions
- Riskiest: the scheduled Claude run can reliably call Calendar and Gmail-send connector tools and the outbox API unattended. Test cheapest first: one dry run with a test event and a test mail to Dan before building the rest.
- Connector tools may not let us set a stable key on events; assumption is we can store the app item id in the event (e.g. a private property or description marker) to find it again. Check in the same dry run.
- The delivery run is an LLM: it could still misroute. Mitigation: outbox holds only allowed items and the app refuses unknown targets in report-back; the model never composes content, only copies it.
- Cloudflare Access config lives outside git (ADR 0003 option 3 drawback); document it in docs/DEPLOY-CHECKLIST.md. Automation paths (outbox, wall) need bypass or service-token rules.
- GOAL.md says "Drive unused" and lists "reading Dan's personal Drive" as a non-goal. Proposed GOAL change: Drive is used read-only for one dedicated input folder. Needs Dan's OK.

## Effort and sequencing
**L** overall, as three slices, in this order (riskiest first):
1. (M) Outbox API + delivery run for invites and digest, with the dry-run test. Unblocks go-live without `PAUSED`.
2. (S) Cloudflare Access sign-in and JWT check. Needed before go-live; can run parallel.
3. (S) Drive input folder in the import path.
Depends on ADR 0007. Technical foundation plus user value. HC-20 as one item may be split on approval.

## Open questions
1. Is the Drive folder a dedicated one (e.g. "Parent OS input") that we may read? Recommend yes, and I update GOAL.md accordingly.
2. Delivery timing: once a day after triage plus Sunday morning for the digest? Recommend yes; invites are under 8 per month so next-day is fine.
3. If the connector cannot mark an event with our key, accept "find by title and date, then update"? Recommend yes, decided after the dry run.
