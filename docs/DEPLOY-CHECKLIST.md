# Deploy checklist and rollback plan

> For Dan, every deploy. Names only, never values. Sources: src/env.ts, wrangler.jsonc, docs/decisions/0003-threat-model.md, docs/decisions/0005-kill-switches.md, docs/security/audit-2026-11-29.md. Deploy only via git -> Cloudflare (`ship` skill); never `wrangler deploy` by hand.

## 1. One-time setup (Dan)
- [ ] Cloudflare account exists.
- [x] D1 database `homebrain` created (2026-11-29); its id is in wrangler.jsonc `database_id`. Still to do: apply migrations (section 3).
- [ ] **Cloudflare Access app (HC-20b, ADR 0007; replaces the Google OAuth client):** Zero Trust -> Access -> Applications -> self-hosted, on the app hostname.
  - Policy "Allow": the two parent addresses only. Login: one-time PIN. Session 30 days.
  - Bypass (everyone) for these paths only: `/health`, `/wall` and assets, `/api/wall/*`, `/api/automation/v1/*`, `/api/delivery/v1/*`. They keep their own credentials (wall link token, `AUTOMATION_TOKEN`, `DELIVERY_TOKEN`).
  - Enable Access on workers.dev and preview URLs (Workers -> homebrain -> Settings -> Domains & Routes), or `/api/app/*` answers 401.
  - Team domain (`<team>.cloudflareaccess.com`) -> `ACCESS_TEAM_DOMAIN`; AUD tag -> `ACCESS_AUD`. Missing either: every sign-in 401s.
  - The SPA shell is protected at the edge only; the Worker verifies only `/api/app/*`.
  - Check: a parent sees the app; a stranger gets the Access block page; `curl <APP_URL>/api/app/me` without Access gives 401.
- [ ] **Delivery run (ADR 0007, replaces the refresh token):** assistant account has Google Calendar and Gmail connectors. Scheduled task "Parent OS delivery": instructions `automation/delivery/PROMPT.md`, tools `automation/delivery/config.json`, secrets `APP_URL` + `DELIVERY_TOKEN`. Schedule: daily 07:15 Europe/Amsterdam (also sends the Sunday 07:00 digest); triage runs daily 06:30.
- [ ] **G1 Gmail send:** the delivery task sends one mail to yourself (the dry run only drafts). If send is missing, use ADR 0007 option 4 (Apps Script) or Email Routing for the digest.
- [ ] **G2 tool restriction:** the task may use only the tools in `automation/delivery/config.json` (Calendar list/get/create/update/delete, Gmail send, outbox script; the dry run alone adds `create_draft` via `dry-run.config.json`). Reading a mail and searching Drive must fail. Triage: no Calendar write, no send. If tools cannot be restricted per task, move to option 4. Confirm exact tool names and fix `config.json`.
- [ ] **G3 calendar sharing (Dan):** in the assistant's Google Calendar create "Familie" and "Werk-uitnodigingen"; share each with the assistant account, "Make changes to events" (same for any parent calendar written to directly). Copy the calendar ids (Settings -> Integrate calendar) into `calendars.family` and `calendars.work` in `automation/delivery/config.json`; parent addresses into `recipients`; Dan's work address into `workAttendee`. The run refuses to start while any `REPLACE_WITH_` value is left.
- [ ] **Drive input folder (HC-20c, Dan):** in the assistant's Drive create "Parent OS input", shared with the two parents only (edit rights). Copy its id (last part of the folder URL) into `drive.folderId` in `automation/triage/config.json` (replaces `REPLACE_WITH_DRIVE_FOLDER_ID`). Confirm the triage task's read-only Drive tool names (search, metadata, read content). Drive tools reach the whole Drive and only the prompt limits them to this folder, so this must be the assistant's only Drive content. Drop a test file; it must show in review after a triage run.
- [ ] **Delivery dry run:** run once with `DRY-RUN` in its instructions (one test event, found by its marker and deleted; one unsent draft). The "delivery" report shows `dryRunEvents: 1, dryRunDrafts: 1`. Only then switch on the schedule.
- [ ] **Cloudflare Git integration (Dan, first deploy):** Workers -> homebrain -> Settings -> Builds -> connect `dalhhorn-ship-it/homebrain`, production branch `main`, build `npm run build`.
- [ ] Custom domain or workers.dev hostname chosen (becomes `APP_URL`).

## 2. Config (names only)
Plain vars in wrangler.jsonc. Check, don't change:

| Var | Production value | Why |
|---|---|---|
| `ENVIRONMENT` | `production` | Anything but `development`/`test` is production (fail closed, TD-003) |
| `ADAPTERS` | `google` | `standin` makes every request 503 (T15). Guard still checks it until TD-023 is done |
| `AUTH_PROVIDER` | `access` | Cloudflare Access sign-in. `standin` only in development/test |
| `OFFICE_HOURS` | `08:30-17:30` | Work-calendar busy check |
| `DRIVE_DROP_OWNER` | optional, default `Dan` | Owner of the Social Schools klassenbrief card (HC-32); `Dan` or `Partner` |

Secrets: `npx wrangler secret put <NAME>` (or dashboard). Never in wrangler.jsonc or git:

| Secret | Required | What |
|---|---|---|
| `PARENTS` | yes | JSON `[{"email": "...", "owner": "Dan"}, {"email": "...", "owner": "Partner"}]`. Empty or malformed: nobody signs in |
| `SENDER_ALLOWLIST` | yes | Comma list of school senders or `@domain`. Empty: every mail skipped |
| `DELIVERY_TOKEN` | yes | `openssl rand -base64 32`; 32+ chars, different from `AUTOMATION_TOKEN` (else delivery API 401s everything). Same value in the delivery run's secret store (ADR 0007) |
| `AUTOMATION_TOKEN` | yes | `openssl rand -base64 32`. Same value in the triage run's secret store. Missing: automation API answers 401 to everything |
| `ACCESS_TEAM_DOMAIN` | yes | e.g. `<team>.cloudflareaccess.com` (plain var is fine). Missing: 401 |
| `ACCESS_AUD` | yes | AUD tag of the Access app. Missing: 401 |
| `WORK_EMAIL_DAN` | work invites | Dan's work address, the only extra invite recipient (T9, T10) |
| `APP_URL` | yes | `https://<host>`, no trailing slash. OAuth redirect, Origin check, digest and invite links |
| `PAUSED` | no (unset) | Kill switch, section 6. Keep unset normally |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no | Retired by HC-20b. Do not set |
| `GOOGLE_ASSISTANT_REFRESH_TOKEN` | no | Retired by ADR 0007. Do not set |

No session secret: ids are random 256-bit values; only their SHA-256 is in D1. To end sessions, see section 7.

## 3. Database
- [ ] Apply migrations **before** the code needing them: `npx wrangler d1 migrations apply homebrain --remote` (the Git build does not). Forward-only and additive, so the previous code still runs.
- [ ] Check: `npx wrangler d1 migrations list homebrain --remote` shows nothing pending.
- [ ] **0025_wall_ticks.sql (HC-37, additive: audit table for wall ticks):** apply to the live database only with Dan's explicit yes, and before the code that ticks is deployed (the tick route writes `wall_ticks`). Until applied, a wall tick fails (the tablet shows "Opslaan lukte niet" and rolls back) and Meer > Wandscherm cannot list ticks. Check after: `npx wrangler d1 execute homebrain --remote --command "SELECT count(*) FROM wall_ticks"`.

## 4. Go / no-go (all must be yes)
- [ ] **Google sign-in implemented:** `googleProvider.complete` (src/features/auth/provider.ts) does token exchange and ID-token checks (signature, `aud`, `iss`, `exp`, `email_verified`), with tests. **Today a parked stub: NO-GO.**
- [ ] **Delivery set up (ADR 0007):** `DELIVERY_TOKEN` set, delivery task created, G1, G2, G3 and dry run done. Otherwise the outbox fills (digest expires after 24 h); until then deploy with `PAUSED=delivery`.
- [ ] `python3 scripts/metrics.py test` and `bash scripts/check.sh` green on the deployed commit.
- [ ] No open high or medium security finding (docs/security/).
- [ ] Every secret in section 2 set; `database_id` real; migrations applied.
- [ ] 2027-28 school holiday dates checked.
- [ ] Scheduled triage run has the Gmail connector and the same `AUTOMATION_TOKEN`.

## 5. Smoke test after deploy (Dan, about 10 minutes)
1. **Health:** `GET /health` gives `{"status":"ok","version":...}` with the expected version.
2. **Headers:** home page has `Content-Security-Policy`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`; no `Strict-Transport-Security` means enable HSTS in the zone (TD-011).
3. **Sign-in:** `/auth/login` goes to accounts.google.com. A PARENTS address lands on the app; any other Google account gets "Geen toegang". `/api/app/me` without a cookie gives 401.
4. **Automation:** `POST /api/automation/v1/runs` and `POST /api/delivery/v1/outbox/claim` without a token both give 401. First triage run: Meer -> Automatisering.
5. **Digest:** Sunday 07:00 Amsterdam time the digest job queues one mail per parent; after delivery (07:15) each parent has one, and runs "digest" and "delivery" report ok. An item stuck "uncertain" was probably sent but not acknowledged: check the inbox first. It is never resent automatically.
5b. **Weekmail (HC-37):** Saturday 08:xx Amsterdam time (`WEEKMAIL_HOUR` in src/features/my-week/domain/weekmail.ts, plus a per-address minute 0-44) the `weekmail` job queues one mail to Dan (the `PARENTS` entry with owner Dan) for the coming Monday to Sunday: subject "Week N: d t/m d maand", one section per kid, a "Print in de app" link only when `APP_URL` is https. At-most-once per week through the outbox row `weekmail:<monday>`. **The delivery run claims once a day at 07:15, so the mail leaves Sunday 07:15 (about 23 h after queueing, inside the 24 h mail expiry)** unless a Saturday delivery run (about 08:30) is added in the scheduled task, or `WEEKMAIL_HOUR` is moved to 7: Dan decides (ADR 0016, open point). An item stuck "uncertain" is never resent: check the inbox first. Manual check (AC 24): open the mail in Gmail and use print preview: one A4 landscape page per kid, no cut-off columns. Stop it with `PAUSED=weekmail`.
6. **Wall link (HC-37):** Meer -> Wandscherm -> create link, open on the tablet: "Mijn week" with the kid switch Loui / Edial appears (the tablet needs one reload after this deploy; `/api/wall/dates` is gone). Revoke: the tablet shows "Deze link werkt niet meer" within the refresh interval.
7. **Invites off/on:** `npx wrangler secret put PAUSED` with `invites`: no new "invites" run report after the next 15-minute tick. Then `npx wrangler secret delete PAUSED`; the next tick publishes again.
8. **Stand-in guard:** covered by src/worker.test.ts; don't flip production vars to test it.

## 6. Kill switches (no code redeploy, secrets kept)
`PAUSED` (comma list, a secret so Git deploys don't overwrite it; ADR 0005):

| Value | Stops |
|---|---|
| `invites` | Calendar publisher job and outbox event items |
| `digest` | Sunday digest job and outbox digest mail (`digest:` targets only) |
| `weekmail` | Saturday week mail job and outbox weekmail items (`weekmail:` targets only); the digest and `PAUSED=digest` do not touch it (ADR 0016) |
| `delivery` | Outbox serves nothing (`claim` empty); acks still accepted so in-flight items settle (ADR 0007) |
| `ingest` | Whole automation API (triage, backfill, plan drafts) answers 503 |
| `wall` | Wall API answers 503 |

Example: `wrangler secret put PAUSED` with `invites,ingest`. Resume: `wrangler secret delete PAUSED`.

Unknown values (e.g. `invite`) are silently ignored: verify each paused area stopped. At first deploy, confirm a `PAUSED` secret survives a Git deploy.

## 7. Rollback plan
| Situation | Action | Who |
|---|---|---|
| Bad deploy (errors, broken UI) | Dashboard -> Workers -> homebrain -> Deployments -> roll back. Then revert the commit on `main` via PR so the next Git build does not bring it back | Dan |
| Bad migration or data damage | No down scripts. `npx wrangler d1 time-travel info homebrain`, then `... time-travel restore homebrain --timestamp=<before the deploy>`. Roll code back too if it needs the newer schema | Dan |
| Delivery misbehaves or outbox shows a halt review item | `PAUSED=delivery` stops all outbound. A refused echo halts the outbox itself; clear the review item after checking `automation/delivery/config.json` | Dan |
| Delivery token leaked | `wrangler secret put DELIVERY_TOKEN` with a new value; update the scheduled task; `PAUSED=delivery` meanwhile. It can claim app-rendered items but cannot change Dates | Dan |
| Invites, digest or weekmail misbehave | `PAUSED=invites`, `PAUSED=digest` or `PAUSED=weekmail` (section 6). Wrong events already sent: delete by hand in Google Calendar; the app marks them hidden and never recreates them | Dan |
| Ingest misbehaves (bad items, prompt injection) | `PAUSED=ingest` or pause the triage run; clean up in the review queue | Dan |
| Wall link leaked | Meer -> Wandscherm -> Link intrekken (`DELETE /api/app/wall/link`); create a new one for the tablet. `PAUSED=wall` stops the wall | Dan or partner |
| Automation token leaked | `wrangler secret put AUTOMATION_TOKEN` with a new value; update the scheduled run's secret. Old token stops immediately | Dan |
| OAuth client secret leaked | Reset in Google Cloud Console, then `wrangler secret put GOOGLE_CLIENT_SECRET` | Dan |
| Assistant refresh token leaked | Revoke the app in the assistant account (Security -> third-party access), consent again, `wrangler secret put GOOGLE_ASSISTANT_REFRESH_TOKEN` | Dan |
| Session stolen / end all | `npx wrangler d1 execute homebrain --remote --command "DELETE FROM sessions"`. Lock out one person: remove them from `PARENTS` | Dan |

Claude prepares commands and PRs for these; it never deploys, pushes to `main` or sets secrets.

## One-off: top up practice cards of existing tests (HC-36)

Only after the owner's explicit yes; never automatic. Tests created before HC-36 can have fewer than three practice cards. The top-up creates the missing ones (never touches done cards or edits existing cards, safe to repeat). It is an automation-zone call, so it needs the bearer token. Run from any folder; first without `apply` (dry run, only counts), then with it:

```
curl -s -X POST "$APP_URL/api/automation/v1/practice-topup" -H "Authorization: Bearer $AUTOMATION_TOKEN" -H "Content-Type: application/json" -d '{}'
curl -s -X POST "$APP_URL/api/automation/v1/practice-topup" -H "Authorization: Bearer $AUTOMATION_TOKEN" -H "Content-Type: application/json" -d '{"apply": true}'
```

Response: `{tests, toppedUp, cardsCreated, applied}`. Code: `src/features/triage/domain/practice-topup.ts`.

