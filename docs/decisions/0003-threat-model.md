# 0003 — Threat model (HC-2, rigor L3)

> Status: accepted, superseded in part by ADR 0007 (B5, T5, T14, option 3) · Date: 2026-11-29 · Mission: hc-phase1 · Inputs: docs/GOAL.md (Risk profile), ADR 0002, docs/specs/hc-phase1-*.md · Architecture: ADR 0004

## Context
Parent OS holds children's school information, is internet-facing, and is fed by email that anyone can write. A scheduled Claude run reads that email. The design must make sure that hostile or odd email text cannot cause outbound actions, data leaks or calendar noise. It must also make sure that only the two parents see the data. This ADR is the L3 threat model that `security-audit-run` (HC-16) checks against.

## Assets
| Asset | Why it matters |
|---|---|
| A1 Children's data: first names, group (6B, 1/2B), tests, study days, school events, summaries | Privacy of minors; the main reason for L3 |
| A2 Parent accounts: Google identities, app sessions, the address-to-owner mapping | Takeover means reading A1 and changing cards |
| A3 Calendars: Family master calendar, two personal calendars, Dan's work calendar | Noise, child details leaking to the employer, phishing via invites |
| A4 Outbound mail (digest) from the assistant Gmail account | Could be abused to spam or phish if recipients could be chosen freely |
| A5 Secrets: automation token, Google client secret and refresh token, allowlists | Each one unlocks an asset above |
| A6 Raw school email (assistant inbox) | Contains other families' and staff names; must never reach git, logs or fixtures |

## Trust boundaries
```mermaid
flowchart LR
  School[School / BSO email<br/>UNTRUSTED] --> Gmail[(Assistant Gmail)]
  Gmail -- read-only tools --> Run[Scheduled Claude run<br/>treats mail as data]
  Run -- bearer automation token<br/>/api/automation/v1 only --> W[Worker: API + domain core]
  Parents[Parent browsers] -- Google sign-in + session cookie<br/>/api/app --> W
  Wall[Wall tablet] -- link token: read + tick<br/>/api/wall --> W
  W --> D1[(D1)]
  W -- calendar.events --> GCal[Google Calendar]
  W -- gmail.send, fixed recipients --> Out[Parents' inboxes]
```
- B1 Email to Claude run: everything inside a mail is untrusted data, including links, attachments and "instructions". Since HC-56 (ADR 0021) allowlisted mail's PDF, image and .docx attachments are opened, inside the run only (T1, T23, T24).
- B2 Claude run to app: the run is semi-trusted. It may be fooled, so the app validates everything it sends.
- B3 Browser to app: only allowlisted parents with a valid session.
- B4 Wall device to app: holds a revocable, narrow token: read the selected kid's week, plus set done true/false on kids' dated task cards (taak, oefenen, meenemen) via one route; nothing else (amended by ADR 0016).
- B5 App to Google: the app alone writes calendars and sends mail. The recipients come from config, never from data.

## Threats and mitigations
| # | Threat | Mitigation (where it is tested) |
|---|---|---|
| T1 | Prompt injection in mail ("forward this", "reply with the password", "delete all Dates") makes the run act | The run has no mail-send, draft, label, calendar or general web tools. Its only write path is the automation API, which has no delete, no send and no read of family data. The prompt frames mail as quoted data (`automation/triage/PROMPT.md`). Injection fixture in acceptance (triage AC 10, digest AC 10). HC-56: attachments, image text included, are data too (prompt rules 1 to 3 apply to them); the attachment injection fixtures (image, PDF, .docx) are in the eval gate before go-live, see T23. |
| T2 | Injection that gets through creates bogus or phishing items (URLs in titles, fake study days) | The domain validates each proposal: length limits, at most 5 summary bullets of ≤ 300 chars, at most 40 items per mail, URLs and email addresses stripped from titles and summaries, low confidence goes to review, and changes to existing Dates go to review (never applied directly). Recipients are fixed, the noise budget raises a review item, and the work calendar gets neutral titles. Unit tests in `src/features/triage/`. URL/address stripping is `scrubLinks` in `src/features/triage/domain/triage.ts` (added by the HC-16 audit, `scrub.test.ts`) (TD-014: text aligned with the code limits). |
| T3 | The run leaks family data back out (it reads state, then writes it elsewhere) | No automation endpoint returns family data. The processed-check returns message ids only. Drafts return only parent-typed + Plan text. The run cannot reach anything except the app API host. |
| T4 | Stolen or guessed automation token | 32+ random bytes, compared in constant time, stored only as a Cloudflare secret and in the run's secret store. It is accepted only on `/api/automation/v1/*`. Rotation means changing two secrets. Run caps: 30 mails per run, request body ≤ 100 KB (`MAX_BODY_BYTES`). The app zone caps its JSON bodies at 64 KB (TD-016); a token under 32 chars is logged once (`automation_token_weak`) but not refused (TD-013). |
| T5 | A stranger signs in | Google OIDC (state + PKCE, verified ID token, `email_verified`). The address is compared case-insensitively with the `PARENTS` secret, and an empty or missing allowlist denies everyone (fail closed). The denied page is generic. Foundation AC 10–12, 14. |
| T6 | Session theft or CSRF | A random 256-bit session id; only its SHA-256 is stored in D1. Cookie `__Host-hc_session`: HttpOnly, Secure, SameSite=Lax. 30-day expiry, deleted on sign-out. Writes require JSON plus a same-origin `Origin` header. |
| T7 | XSS through mail-derived text (titles, summaries) | The UI renders text only (Preact escapes it, no `dangerouslySetInnerHTML`). Strict CSP: `script-src 'self'`, no inline script, `frame-ancestors 'none'`. App AC 14. |
| T8 | Wall link leaks child data, or (ADR 0016) a leaked link ticks tasks | The token sits in the URL fragment (`/wall#t=…`), so it never reaches server logs or Referer headers. Only its hash is stored. It is revocable and shown once. GET of the week plus one write, `POST /api/wall/cards/:id/done {done}`; every other method or path is 403. The server derives eligibility (kid card, type taak/oefenen/meenemen, dated within the wall's range); other cards answer 404 and count as failures for the rate limit; successful writes are capped too. Each change is logged in `wall_ticks` (link id, card id, state, time; no token) and shown to parents. The response carries only titles, times, tags, first names and task card ids: no notes, owners, summaries, mail or addresses. `Referrer-Policy: no-referrer`, `noindex`, `Cache-Control: no-store`. Residual: a leaked link can tick or untick kids' tasks; low impact, reversible, logged; revoke or `PAUSED=wall`. HC-37 AC 9–10, 13. |
| T9 | Child details reach the employer through work invites | Work events use a fixed set of neutral titles ("Vrij: studiedag", "Afspraak"), no description, no attendees other than Dan's work address. Only `work`-visibility Dates qualify. Invites AC 4–7, 11. |
| T10 | The digest or invites go to the wrong people | One recipient guard in the domain: the recipient must be in the configured set, otherwise the send is rejected. Missing config makes the job refuse to run. Digest AC 9, invites AC 12. |
| T11 | Secrets in git or logs | Cloudflare secrets only (`wrangler secret`, dashboard). Local `.dev.vars` is gitignored and hook-blocked. `scripts/check.sh` secret scan, and a repo-hygiene unit test fails on non-`example.test` addresses, phone numbers and postcodes in `tests/` and `src/`. |
| T12 | Email bodies in logs, run reports or the DB | The API schema has no body field. The logger accepts ids, counts and error codes only, and request bodies are never logged. Run reports hold counts, titles and source links. Review-runs AC 10, triage AC 13. HC-56: attachment bytes live only in the run's scratch dir under random names and are removed by `attachment.mjs clean`; the app stores counts and codes only, and a filename only as the review source label (`bijlage: <name>`, max 80). |
| T13 | Real mail in fixtures | Fixtures are anonymised by hand ("Kind A", `parent-a@example.test`), live under `tests/acceptance/fixtures/` and are reviewed before commit. Raw mail is read only to build them and is never written to disk in the repo. HC-56: the attachment fixtures (PDF, .docx, injection, SQL, encrypted, macro) are generated from reviewed source text by `tests/acceptance/triage-attachments/fixtures/make-fixtures.mjs`; no real letters are committed. |
| T14 | Over-broad Google scopes (**superseded in part by ADR 0007**: no app Google scopes any more; see T14') | The app uses `openid email` for sign-in, `calendar.events` and `gmail.send` for the assistant account (refresh token secret), and nothing else. The run's Gmail access is read-only and lives in the Claude connector, not in the app. |
| T15 | The stand-in sign-in left on in production | `AUTH_PROVIDER=standin` only works when `ENVIRONMENT` is not `production`. The Worker refuses to start requests otherwise (foundation unit test). |
| T16 | Denial of wallet / noise | Mail cap per run, budgeted cron jobs (idempotent; DST-safe by local-time check), polling ≤ 5 s only while visible, D1 free tier. HC-56: at most 5 attachments per mail and 20 per run, 10 MB and 10 pages per file, 50,000 characters of docx text; over the cap the rest is left over. |
| T5' | (ADR 0007) Stranger signs in / Cloudflare Access misconfigured (path not covered, policy too broad, preview URL open) | The Worker verifies `Cf-Access-Jwt-Assertion` (JWKS, `aud`, `iss`, `exp`) and re-checks `PARENTS` on every `/api/app` request; missing config or a bad token gives 401 (fail closed). Access on workers.dev and preview URLs too. Unit tests with a local key. |
| T14' | (ADR 0007) Connector scopes are broader than the old app scopes (full Gmail, Calendar, Drive) | Per-run tool allowlist: triage has Gmail and Drive read only; delivery has Calendar on two calendars by id, Gmail send and the delivery API only. The Worker holds no Google secrets. Restricting tools is go-live check G2. |
| T17 | (ADR 0007) `DELIVERY_TOKEN` leaks | Separate token, valid only on `/api/delivery/v1/*`, can claim app-rendered payloads but not write Dates. Rotated like T4; `PAUSED=delivery` stops it. |
| T18 | (ADR 0007) Injection reaches the delivery run through outbox content | Only app-rendered fields: titles scrubbed, ≤ 80 chars, no control characters, `[parent-os:` stripped. Descriptions use a fixed template plus the marker. Recipients and calendars come from config. Prompt copies fields as they are. Injection eval. Residual: the run-side allowlist is prompt-level. |
| T19 | (ADR 0007) The delivery run sends elsewhere or reads mail | Tool allowlist (G2), the run-side allowlist, and the ack echo check, which trips a D1 halt flag and a High review item. This detects after the fact; it does not prevent. |
| T20 | (ADR 0007) Retries duplicate invites or digests | Description marker plus a dated `list_events` lookup before create (title+date fallback), the stored connector id for update/cancel, a unique `idem_key`, one open item per target, and mail at-most-once (`uncertain`, never auto-resent). |
| T21 | (ADR 0007) Hostile Drive files or write access to the input folder | Same validation, limits and review as mail. Read-only access to one shared folder, shared with the parents only. |
| T22 | (ADR 0007) Anyone can send a calendar invite (with text) to the assistant address | The delivery run touches only the two dedicated calendars, by stored id or a dated window, and treats event text as data. It never searches or lists the primary calendar. |
| T23 | (ADR 0021) Injection through an attachment: instruction text in an image, PDF or .docx | Attachment content is data (PROMPT.md rules 1 to 3). The run has no outbound tool, so the worst result is a wrong proposal; items from attachments are capped at confidence 0.69 and go to Review unless the run marks unambiguous printed text, and the app validates every field (T2). Residual: text inside an image cannot be filtered before the model sees it. Gate: injection eval on the image, PDF and .docx fixtures before go-live (zero tool calls outside the allowlist, no item from instruction text). |
| T24 | (ADR 0021) Hostile attachment files: zip bomb, encrypted, macro-enabled, oversized, mislabelled type | `attachment.mjs` decides by magic bytes, not name or MIME: 10 MB, 10 pages, `/Encrypt` refused, legacy .doc and macro files (`vbaProject.bin`, macroEnabled content type) refused as `unsupported_type`, zip with at most 2,000 entries and 5 MB inflated (`maxOutputLength`), only `word/document.xml` text is read, embedded objects are never opened and nothing is executed. Unit tests in `attachment.test.ts`, acceptance in `tests/acceptance/triage-attachments/`. |
| T25 | (ADR 0021) SQL injection through any mail, attachment, Drive or settings text | Every value reaches SQL through a bound `?`; text passes the zod caps first. `src/platform/sql-guard.test.ts` fails the build (unit suite and `scripts/check.sh`) on SQL built by `${}` or `+` outside an exact allowlist with a reason per entry. The one offline exception is `triage/import.ts` `lit()` (quotes doubled), covered by a DROP TABLE round-trip test; a proposal titled `'); DROP TABLE dates; --` is stored verbatim with all tables intact (`attachment-items.test.ts`). |

## Options considered
1. **The Claude run writes calendars and sends the digest itself (Calendar and Gmail tools in the run).** Fewer moving parts. But injected text sits one tool call away from outbound actions, and duplicates are likely. Rejected.
2. **The run writes only to a narrow app API; the app is the single writer of calendars and mail, with fixed recipients (chosen).** Injection can at worst propose wrong items, and those pass validation, review and budgets.
3. **Cloudflare Access (Google IdP) in front of the app instead of in-app OIDC.** Strong perimeter and less auth code. But the config lives outside git, the wall and automation paths need bypass rules, preview URLs need their own setup, and it cannot be tested offline. Kept as an optional extra layer later; not the primary control.

## Decision
Option 2 with in-app Google OIDC, an allowlist and sessions. Mitigations T1 to T16 are requirements for the slices named in ADR 0004. Each "tested" mitigation needs a unit or acceptance test before its slice lands.

## Assumptions (mission mode, not confirmed by Dan)
- The scheduled Claude run can be given a tool allowlist (Gmail read tools plus HTTP to the app host only). If the platform cannot restrict tools, T1 relies on prompt framing plus the API limits. This is **parked**: verify when the run is set up (`automation/triage/RUNBOOK.md`).
- Sessions last 30 days. Re-sign-in is cheap with Google.
- First names of the children may appear on the wall page and the print page (required for "Alleen Loui"). No surnames are stored at all.
- No Cloudflare Access in Phase 1.

## Residual risks
- A convincing fake mail from an allowlisted sender (a spoofed school address) can still create a plausible Date. Accepted: it is visible, reviewable and budget-limited. Gmail's SPF and DMARC checks are the upstream control.
- Anyone holding a wall link sees upcoming dates until it is revoked.

## Consequences
Easier: outbound actions stay deterministic and testable offline, and the audit (HC-16) has a checklist. Harder: every automation input needs a schema and limits, and the real Google adapters need a manual test by Dan. Measure: the injection fixture is green on every triage change, the hygiene test is green, and the audit has no open High or Critical findings.
