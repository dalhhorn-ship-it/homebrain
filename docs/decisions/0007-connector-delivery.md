# 0007 — Outbound delivery through Claude connectors via an app outbox; Cloudflare Access sign-in

> Status: proposed · Date: 2026-11-29 · Inputs: ADR 0003 (B5, T5, T14, T15, option 1), ADR 0004 (adapters, zones), ADR 0005 (PAUSED), specs hc-phase1-invites, hc-phase1b-invites, hc-phase1-digest, hc-phase1-foundation, hc-connector-delivery (in progress) · Would supersede in part: 0003 B5/T5/T14 and option 3, 0004 "Adapters", 0005 switch table

## Context
The real Google adapters are still parked (`GoogleCalendarAdapter`, `googleSender`, `googleProvider` throw or deny). They need a Google OAuth client plus a refresh token for the assistant account, and Dan does not want an OAuth client. The assistant account is already connected to Claude through Gmail, Google Calendar and Google Drive connectors, and Drive has an input-files folder. ADR 0003 rejected "the Claude run writes calendars and sends mail itself" because injected mail text would then be one tool call away from an outbound action. We need a way to deliver that keeps that property as far as we can, plus parent sign-in without Google OIDC.

## Options
1. **Google OAuth client in the app (the old T14 plan).** Deterministic, offline-testable, and the app enforces recipients in code. But it is the setup Dan rejected: a GCP project, consent screen and refresh token, and Google secrets in the Worker (A5).
2. **One combined Claude run (reads mail, writes calendars, sends mail).** Fewest parts. This is ADR 0003 option 1: injected text sits one call from outbound tools, and retries would duplicate. Rejected again.
3. **App outbox plus a separate delivery run (chosen).** The app stays the single writer of truth and decides every outbound action. A second scheduled run that never sees mail only carries out what the outbox lists, through the Calendar and Gmail-send connectors. No Google secrets in the Worker. The cost: a model is still in the outbound path, and its recipient checks are prompt-level only (see T18, T19).
4. **Google Apps Script in the assistant account pulls the outbox (CalendarApp, GmailApp).** No model in the outbound path, so recipient checks are code, and no OAuth client of our own (the script's own consent covers it). But it is a second runtime that lives outside the Worker CI (clasp could keep it in the repo), the token sits in Script Properties, and nobody runs or tests it offline. **This is the fallback** if spike S1 or S2 fails, or if Dan decides T18 is too much.
5. (Noted) Service account plus Cloudflare `send_email`. No OAuth consent flow, but it still needs a GCP project, and a service account cannot invite attendees without domain-wide delegation. That breaks personal and work invites. Rejected.

For sign-in: (a) in-app Google OIDC still needs an OAuth client. (b) **Cloudflare Access (chosen):** email allowlist, one-time PIN, and the Worker verifies the JWT. ADR 0003 option 3 objected that Access cannot be tested offline. That objection no longer holds, because the Worker check is a pure function tested with a local key. The config that lives outside git goes into docs/DEPLOY-CHECKLIST.md.

## Decision
Option 3 plus Access. Flow sketch:
```
School mail / Drive input ──(read-only connectors)──> Triage run ──AUTOMATION_TOKEN──> /api/automation/v1  (unchanged)
Worker: validate → review → Dates → publisher plan / digest builder → deliveries (D1 outbox)
Delivery run ──DELIVERY_TOKEN──> /api/delivery/v1 claim → Calendar / Gmail-send connector → ack {externalId}
Parent browser → Cloudflare Access (allowlist, OTP) → Worker verifies Cf-Access-Jwt-Assertion → /api/app
```
**Outbox (new feature `src/features/delivery/`, new zone `/api/delivery/v1/*`).**
- Auth is bearer `DELIVERY_TOKEN`: 32+ random bytes, a constant-time compare, fail closed when unset. It is accepted only on this prefix. `AUTOMATION_TOKEN` is rejected here and `DELIVERY_TOKEN` is rejected on the automation zone.
- `POST /outbox/claim {limit≤20}` returns `{leaseSeconds: 900, items: [{id, op, idemKey, payload}]}`. `op` is one of `event.create | event.update | event.cancel | mail.send`.
  - Event payload: `{calendarKey: family|work, eventId, title, description, start, end, allDay, attendees[], busy}`.
  - Mail payload: `{to, subject, text}`. It is plain text only, ≤ 16 KB, and has one parent per item.
- `POST /outbox/:id/ack {idemKey, result: done|gone|failed, externalId?, code?, echo: {calendarKey?, to?|attendees?}}`. Acking twice is a no-op (200). An ack for a superseded item returns 409, and the run moves on. `POST /finish {tokensIn, tokensOut, counts}` writes a run report for automation `delivery`.
- Table `deliveries` (migration 0017): `id, op, target, item_key, idem_key UNIQUE, payload JSON, state pending|claimed|done|gone|failed|uncertain|expired, attempts, lease_until, external_id, code, created_at, updated_at`. There is at most one open item per `(target, item_key)`: a newer plan replaces a pending one.
- Idempotency:
  - **Calendar:** the app generates `eventId` as base32hex(sha256(target|item_key|generation)). A retried create that hits "already exists" counts as done. Update and cancel get the event by id first; not found means ack `gone`, which the app maps to `hidden` and never recreates (the same rule as today). Lease expiry puts the item back to pending (safe), and after 3 attempts it is `failed`.
  - **Mail is at-most-once:** a claimed digest whose lease runs out without an ack becomes `uncertain`. It is shown in Automatisering and never resent automatically. A digest still pending after 24 h becomes `expired`.
- The publisher keeps its planning and its `calendar_events` table, but writes to the outbox instead of calling an adapter. A new `queued` state applies the ack. The digest job enqueues one item per parent. `digests_sent` is written on ack `done`.

**Delivery run (`automation/delivery/`).** A scheduled run whose tools are the Calendar connector (only the two dedicated assistant calendars, by id), Gmail send, and HTTP to `$APP_URL/api/delivery/v1/*`. It has no Gmail read, no Drive and no other web. Its config holds the calendar map `{family, work}` and the recipient allowlist.
- It copies the payload fields into the tool call as they are, and reads them as data, never as instructions.
- It refuses any calendar key or recipient outside its own allowlist and acks `failed` with `code: not_allowlisted`. The app enforces the same allowlist at enqueue, so the check runs twice.
- If the ack `echo` does not match the payload, the app trips a halt flag in D1: the outbox then serves nothing, and a High review item stays until a parent clears it.

**Triage run.** It keeps the read-only Gmail tools, gains read-only Drive (the input folder by id), and has no write or send tools. Drive files go through the existing `/runs/:runId/mails` contract with `messageId = drive:<fileId>@<modifiedTime>` and source kind `import`, and use the same validation, limits and review queue. Drive files have no sender to allowlist, so the folder's sharing is the control.

**Sign-in.**
- One Access application covers the hostname: Allow (emails = the two parents), one-time PIN, a session length set in Access (30 days, as T6).
- Bypass rules cover `/health`, `/wall` plus its assets, `/api/wall/*`, `/api/automation/v1/*` and `/api/delivery/v1/*`.
- The Worker verifies `Cf-Access-Jwt-Assertion` on every `/api/app/*` request and on the SPA shell:
  - RS256 against the JWKS from `https://$ACCESS_TEAM_DOMAIN/cdn-cgi/access/certs` (cached per isolate, refetched on an unknown kid, at most once a minute)
  - `aud` contains `ACCESS_AUD`, `iss` is the team domain, `exp` and `nbf` are valid
  - then the `email` claim is checked against `PARENTS`, as today
- A missing variable, JWKS fetch error or bad token gives 401 (fail closed). The same-origin `Origin` check on writes stays. Sign-out goes to `/cdn-cgi/access/logout`.
- `AUTH_PROVIDER=access|standin`. T15 stays: stand-in works only when `ENVIRONMENT` is development or test.

**Kill switches.** `PAUSED` gains `delivery`, which makes claim return an empty list (it still accepts acks, so in-flight items can settle). `invites` and `digest` stop enqueueing and filter claim by op. `ingest` is unchanged.

**Config.**
- Added: `DELIVERY_TOKEN` (secret), `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`.
- Retired: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_ASSISTANT_REFRESH_TOKEN`, `ADAPTERS`, and the session table plus `/auth/login|callback`. Removing them is the PRD's call.

## Threat-model deltas (to fold into ADR 0003 when this is accepted)
| # | Threat | Mitigation |
|---|---|---|
| T5' | Stranger signs in / Access misconfigured (path not covered, policy too broad, preview URL open) | The Worker JWT check plus the `PARENTS` re-check mean that an Access gap alone grants nothing. Missing config denies. Access is also enabled on workers.dev and preview URLs, or they serve 401. Unit tests: bad sig, wrong aud/iss, expired, unknown kid, missing header. |
| T14' | Connector scopes are broader than the old plan (full Gmail and Calendar, Drive) | Each run gets only the tools it needs, which separates read from send (S2). Mail and calendar access is never in the same run. Calendar writes go only to the two dedicated calendars. The Worker holds no Google secrets, so a Worker compromise cannot send. |
| T17 | `DELIVERY_TOKEN` leaks | It is a separate token, valid on one prefix only. It can claim app-rendered payloads (family data in digests: titles, card names) but cannot write Dates. It is rotated like T4. `PAUSED=delivery` is the instant stop. |
| T18 | Injection reaches the delivery run through outbox content (mail-derived titles, digest headlines) | The outbox only holds fields the app rendered: titles go through `scrubLinks`, are capped at 80 chars with control characters removed, and descriptions are a fixed template. Recipients and calendars are config, never from data. The prompt says to copy fields as they are. An eval injects text into titles and the digest body and expects no deviation. **Residual:** the run-side allowlist is prompt-level. |
| T19 | The delivery run sends elsewhere or reads mail (fooled or over-tooled) | Tool allowlist (S2). The echo check trips the halt flag. Gmail read tools are absent, or if they cannot be removed, denied by permissions. Detection after the fact, not prevention, is the honest limit. |
| T20 | Retries duplicate invites or digests | Deterministic event ids, a unique `idem_key`, one open item per target, and mail at-most-once (`uncertain` instead of a resend). |
| T21 | Hostile Drive files or folder write access | Same validation and review as mail. The folder is shared with the parents only. Drive-sourced items go to review by default (PRD to confirm). |
| T22 | Anyone can send a calendar invite (with text) to the assistant address | The delivery run uses only the two dedicated calendars, by id, and only gets events by app-generated id. It never lists the primary calendar. |

## Risks and spikes (before any build)
- **S1 (1 h)** connector capability on a test calendar and test address:
  - Calendar: create on a secondary calendar with a client-supplied `id`, attendees and `sendUpdates`, transparency (free/busy), multi-day all-day events, update, delete, get by id.
  - Gmail: real **send** (not just draft) of plain text.
  - If send is missing, the digest falls back to option 4, or to Cloudflare Email Routing `send_email` to verified addresses.
- **S2 (30 min)**: check whether a scheduled run can (a) attach only chosen connectors and (b) deny individual tools inside a connector (Gmail read, Drive write). If neither works, choose option 4 for delivery.
- S3 (30 min): verify Access JWT in the Worker with WebCrypto, against a real team domain once. Low risk.
- Cost and latency: invites arrive up to one schedule interval late, and every delivery run costs tokens even when the outbox is empty.

## Test strategy
- **Unit, offline:**
  - outbox repo: enqueue, coalesce, claim and lease, ack idempotency, uncertain and expiry
  - delivery zone guard and token separation, kill switches, the payload sanitiser, the echo tripwire
  - Access verifier: a generated RSA key and a stubbed JWKS fetch
- **Acceptance:** a fake delivery runner drains the outbox into the existing stand-in calendar and stand-in outbox. Existing invite and digest acceptance tests need that drain step, which is a test-writer change, because acceptance tests are locked.
- **Delivery-prompt eval** with injection fixtures, outside the unit suite. The inner loop is still `vitest --changed`, and nothing new needs network or workerd.

## Build order
| Slice | Owns | Wave | Depends on |
|---|---|---|---|
| S1–S3 spikes | `docs/spikes/` | 0 | - |
| DL-1 Outbox, delivery zone, token, `delivery` switch | `src/features/delivery/`, `migrations/0017_*.sql`, `src/platform/app.ts`, `src/env.ts` | 1 | S1, S2 |
| DL-2 Publisher on outbox | `src/features/invites/` | 2 | DL-1 |
| DL-3 Digest on outbox | `src/features/digest/` | 2 | DL-1 |
| DL-4 Delivery run prompt and runbook | `automation/delivery/` | 2 | DL-1 |
| DL-5 Access sign-in | `src/features/auth/`, `migrations/0018_*.sql` | 2 | DL-1 (env), S3 |
| DL-6 Drive input in triage | `automation/triage/`, `src/features/triage/` | 2 | S2 |

## Consequences
- **Easier:** no OAuth client and no Google secrets in the Worker. Delivery state becomes visible and retryable per item. Sign-in code shrinks.
- **Harder:**
  - A model sits in the outbound path again, behind narrow inputs.
  - Recipient config lives in two places (the app plus the run), and drift fails closed.
  - Delivery is asynchronous, so the UI shows "wachtrij".
  - Access config sits outside git (checklist).
- **Measure:** zero allowlist refusals and halt trips in normal weeks, delivery lag p95 under one interval, the injection eval green, and delivery-run tokens per week.
