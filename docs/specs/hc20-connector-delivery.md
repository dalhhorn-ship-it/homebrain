# PRD: Delivery and sign-in without a Google OAuth client (connectors)

> Status: approved · 2026-11-29 · by Dan ("Approve" in chat) · Owner: product-manager · Backlog: M1 HC-20

## Problem
Today the app has stand-in adapters only: the real Google Calendar adapter, Gmail sender and Google sign-in all throw (docs/DEPLOY-CHECKLIST.md, NO-GO items). Finishing them means a Google Cloud OAuth client, a refresh token in a secret and broad-ish scopes (ADR 0003 T14). Dan's direction: Claude is already connected to Calendar, Gmail and the Drive folder with the input files, so use those instead.

## Goal and success measure
Traces to GOAL outcomes 3 (invites) and the Sunday digest (criterion 7), plus a usable deployed app. Success: with no Google OAuth client and no Google secret in the app, a real parent signs in, the family and work invites appear in Google Calendar, the digest arrives on Sunday, and the school file is imported, all without Dan touching anything after setup.

## Users and user stories
- As Dan, I want Claude's existing connectors to do the sending, so I set up no Google Cloud project.
- As a parent, I want to sign in with a simple login in front of the app, limited to the two of us.
- As Dan, I want the school's input files in my Drive folder picked up automatically.

## Scope
1. **Outbox (delivery).** The app computes what should exist from approved, future Dates only: the publisher's targets (family and work invites, update/cancel) and the digest content per parent. The automation API exposes this as an outbox (items with a stable key, action create/update/cancel, fields, and the stored event id if any).
2. **Scheduled Claude run executes the outbox.** It creates, updates or cancels events with the Google Calendar connector and sends the digest with the Gmail connector, then reports back per item: event id or message id, status, error code. The app stores the ids, so idempotency, move/cancel, noise budgets and run reports work as today. Items already reported done are not re-listed.
3. **Input files.** The run reads the Drive folder (e.g. the school's praktische-informatie file) with the Drive connector and posts the content to the existing import paths; no new parsing rules.
4. **Sign-in.** Cloudflare Access in front of the app; the Worker verifies the Access JWT (signature, audience, issuer, expiry) and maps the email to the allowlist of the two parents. Dev and tests keep the stand-in provider.
5. Remove the Google OAuth and `GOOGLE_*` secrets from the deploy checklist; update ADR 0003 T14 via a new ADR (follows).

## Non-goals
- Real-time sending (delivery is at the daily run's cadence, plus a Sunday run; see risks).
- Reading calendars or changing events the app did not create.
- The partner work calendar (HC-18), new invite rules, push notifications.
- Sending any mail other than the digest; replying to mail.
- Real accounts or deploys by the agent (Dan does the setup).

## Acceptance criteria
All testable with stand-ins and fixtures; no real Google calls in CI.
1. Given approved future Dates, when the outbox is requested with a valid automation token, then it lists exactly the family and work create items the publisher would produce today, and nothing for to-dos, tests, past or unapproved Dates.
2. Given a Date in the outbox that is a proposed (unapproved) item or contains text from an email body, when the outbox is built, then no free text from mail reaches an item except the fixed titles and approved Date fields.
3. Given the run reports an item with an event id and status done, when the outbox is requested again, then the item is absent (idempotent) and the id is stored.
4. Given a reported event whose Date moves or is cancelled, when the outbox is requested, then it holds an update or cancel item with the stored id and no duplicate create.
5. Given the run reports a failure for one item, when the outbox is requested, then only that item is listed again and the others are unaffected; the failure appears in the run report.
6. Given the Sunday digest is due (19:00 Europe/Amsterdam, DST-safe), when the outbox is requested, then it has exactly one digest item per parent; before then or after a done report, none.
7. Given a work item, when listed, then the recipient is the configured work address only and the title is from the fixed set (as HC-12).
8. Given the month-to-date budget (8 family, 3 work) is exceeded by reported creates, when the next report arrives, then a review item is raised and counts show in Automatisering (as HC-11).
9. Given the run posts a Drive file fixture to the import path, when posted twice, then Dates are created once and the second post changes nothing.
10. Given `PAUSED=invites` or `digest`, when the outbox is requested, then those items are not listed.
11. Given a request with no or a wrong automation token, then 401; the outbox never contains raw email bodies or addresses beyond the configured ones.
12. Given a request with a valid Access JWT for a listed parent, then `/api/app/me` answers 200; with a bad signature, wrong audience, expired token, unlisted email or no header, 401/"Geen toegang".
13. Given `ENVIRONMENT=production` and `AUTH_PROVIDER=standin`, then the Worker refuses requests (T15 stays).
14. Given a day the run did not happen, when the next run requests the outbox, then overdue items are listed once (no duplicates) and the run report shows the gap.

## Risks and assumptions
- **Prompt injection.** Mail the run reads must never steer outbound actions. Mitigation: the outbox is built by the app from approved Dates only; the run executes it verbatim and takes no addresses, titles or text from mail. Triage reading and delivery stay separate steps in the run, and delivery uses only outbox fields.
- **Connector availability / missed day.** Invites and digest are late, not lost; the app lists overdue items and shows "laatste run" in Meer. A missed Sunday digest is sent on the next run, flagged late. Open question below.
- **Least privilege.** Connectors are Dan's own; the task should use only Calendar (events), Gmail (send/read) and Drive (read, one folder) and be told which actions are allowed. The app holds no Google credentials. Access JWT checks rely on the Cloudflare Access audience tag as config, not a secret.
- **Sender identity.** Mail and events come from Dan's connected account, not a separate assistant account (assumption; confirm).
- **Cloudflare Access.** Free plan covers up to 50 users (assumption; verify). The automation API path must be excluded from Access (token auth) or use a service token.
- Assumption: wrong events already sent are removed by hand, as in the rollback table.

## What Dan must do
1. Attach the Google Calendar, Gmail and Drive connectors to the scheduled task; point it at the Drive folder.
2. In Cloudflare: create an Access application for the app host with a policy allowing the two parent emails; bypass or service-token the `/api/automation/*` path; note the audience tag and team domain.
3. Set `AUTH_PROVIDER=access`, audience and team domain in the Worker config (checklist updated); keep `AUTOMATION_TOKEN`.

## Size
M-L. Slices: (1) Access JWT provider, (2) outbox API + report-back for invites, (3) digest outbox, (4) Drive import contract, (5) checklist and ADR. Depends on HC-11, HC-12, digest and triage (all done).

## Open questions (answered by Dan, 2026-11-29)
- Run frequency: Dan: "One run a day is enough". One daily run; on Sundays the digest goes out in that run (no extra Sunday run), so the run's daily time sets the digest time.
- Sender: Dan: the assistant Gmail "is fully yours i have set this up for you". Invites and the digest come from the assistant account (address set as config at deploy, not committed).
- Input files: Dan confirmed the shared Drive folder (assistant-owned; folder id in the run's config, not in code). File types Markdown, plain text, Google Docs and PDF; other files are ignored and listed in the run report.
