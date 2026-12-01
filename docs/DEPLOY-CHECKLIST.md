# Deploy checklist and rollback plan

> For Dan, every deploy. Names only, never values. Deploy only via git -> Cloudflare (`ship` skill); never `wrangler deploy` by hand. Run `npx wrangler` commands in the checkout folder.

## 1. One-time setup (Dan)
- [ ] Cloudflare account exists.
- [x] D1 database `homebrain` created (2026-11-29); its id is in wrangler.jsonc `database_id`. Migrations: section 3.
- [ ] **Cloudflare Access app (ADR 0007, HC-20b):** self-hosted app on the app hostname; policy "Allow" for the two parent addresses, one-time PIN, 30 days. Bypass (everyone) only for `/health`, `/wall` and assets, `/api/wall/*`, `/api/automation/v1/*`, `/api/delivery/v1/*`. Enable Access on workers.dev and preview URLs too (Workers -> homebrain -> Settings -> Domains & Routes). Set `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` (section 2). Check: a parent sees the app; `curl <APP_URL>/api/app/me` without Access gives 401.
- [ ] **Delivery run (ADR 0007):** assistant account has Google Calendar and Gmail connectors. Scheduled task "Parent OS delivery": instructions `automation/delivery/PROMPT.md`, tools `automation/delivery/config.json`, secrets `APP_URL` + `DELIVERY_TOKEN`. Daily 07:15 Europe/Amsterdam (also sends the Sunday 07:00 digest). Triage runs daily 06:30. Details: automation/delivery/RUNBOOK.md.
- [ ] **G1 Gmail send:** the delivery task sends one mail to yourself (the dry run only drafts). If send is missing, use ADR 0007 option 4 (Apps Script) or Email Routing for the digest.
- [ ] **G2 tool restriction:** the task may use only the tools in `automation/delivery/config.json`; reading mail and searching Drive must fail. If tools cannot be restricted per task, move to option 4. Confirm exact tool names and fix `config.json`.
- [ ] **G3 calendar sharing (Dan):** create "Familie" and "Werk-uitnodigingen" in the assistant's Google Calendar, shared with the assistant account (make changes). Copy the ids and addresses into `automation/delivery/config.json` (`calendars`, `recipients`, `workAttendee`). The run refuses to start while any `REPLACE_WITH_` value is left.
- [ ] **Drive input folder (HC-20c, Dan):** create "Parent OS input" in the assistant's Drive, shared with the two parents only; copy its id into `drive.folderId` in `automation/triage/config.json`. It must be the assistant's only Drive content; check that a test file shows in review after a triage run.
- [ ] **Delivery dry run:** run once with `DRY-RUN` in its instructions (one test event, deleted; one unsent draft). The "delivery" report shows `dryRunEvents: 1, dryRunDrafts: 1`. Only then switch on the schedule.
- [ ] **Cloudflare Git integration (Dan, first deploy):** Workers -> homebrain -> Settings -> Builds -> connect `dalhhorn-ship-it/homebrain`, production branch `main`, build `npm run build`.
- [ ] Custom domain or workers.dev hostname chosen (becomes `APP_URL`).

## 2. Config (names only)
Plain vars in wrangler.jsonc (check, don't change):

| Var | Production value | Why |
|---|---|---|
| `ENVIRONMENT` | `production` | Anything but `development`/`test` is production (fail closed, TD-003) |
| `AUTH_PROVIDER` | `access` | Cloudflare Access sign-in. `standin` only in development/test |
| `OFFICE_HOURS` | `08:30-17:30` | Work-calendar busy check |
| `DRIVE_DROP_OWNER` | optional, default `Dan` | Owner of the Social Schools klassenbrief card (HC-32) |

Secrets: `npx wrangler secret put <NAME>` (or dashboard). Never in wrangler.jsonc or git:

| Secret | Required | What |
|---|---|---|
| `PARENTS` | yes | JSON list of `{"email", "owner"}` for both parents. Governs sign-in and the one-time seed of Instellingen > Ouders (ADR 0019); mail and invite recipients then come from Settings. Empty or malformed: nobody signs in |
| `SENDER_ALLOWLIST` | yes | Comma list of school senders or `@domain`. Empty: every mail skipped |
| `DELIVERY_TOKEN` | yes | `openssl rand -base64 32`, 32+ chars, not equal to `AUTOMATION_TOKEN`. Same value in the delivery run's secret store |
| `AUTOMATION_TOKEN` | yes | `openssl rand -base64 32`. Same value in the triage run's secret store. Missing: automation API 401s everything |
| `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | yes | Access team domain (`<team>.cloudflareaccess.com`; a plain var is fine) and app AUD tag. Missing either: 401 |
| `WORK_EMAIL_DAN` | work invites | Dan's work address, the only extra invite recipient (T9, T10) |
| `APP_URL` | yes | `https://<host>`, no trailing slash. Used for OAuth, Origin check, digest and invite links |
| `PAUSED` | no (unset) | Kill switch, section 6. Keep unset normally |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_ASSISTANT_REFRESH_TOKEN` | no | Retired (HC-20b, ADR 0007). Do not set. Unused; delete with `wrangler secret delete <NAME>`, same for `ADAPTERS` |

No session secret: ids are random 256-bit values, only their SHA-256 is stored (section 7 ends sessions).

## 3. Database
- [ ] Apply migrations **before** the code needing them: `npx wrangler d1 migrations apply homebrain --remote` (the Git build does not). Forward-only and additive. Check: `npx wrangler d1 migrations list homebrain --remote` shows nothing pending.
- [x] **0023-0026** (HC-35 School seed + date notes, HC-37 wall_ticks, HC-38 settings_audit): applied to live D1 2026-11-30.
- [x] **0027_card_prev_column.sql (HC-43, column):** applied to live D1 2026-12-01 (Dan: "push en ja"). Without it ticking and unticking a card fail until applied (the UPDATE names the column), so apply before the deploy. Check: `npx wrangler d1 execute homebrain --remote --command "SELECT count(prev_column) FROM cards"`.

## 4. Go / no-go (all must be yes)
- [ ] **Google sign-in implemented:** `googleProvider.complete` (src/features/auth/provider.ts) does token exchange and ID-token checks, with tests. **Today a parked stub: NO-GO.**
- [ ] **Delivery set up (ADR 0007):** `DELIVERY_TOKEN` set, delivery task created, G1, G2, G3 and dry run done. Otherwise the outbox fills (digest expires after 24 h); until then deploy with `PAUSED=delivery`.
- [ ] `python3 scripts/metrics.py test` and `bash scripts/check.sh` green on the deployed commit.
- [ ] No open high or medium security finding (docs/security/).
- [ ] Every secret in section 2 set; `database_id` real; migrations applied (section 3).
- [ ] 2027-28 school holiday dates checked.
- [ ] Scheduled triage run has the Gmail connector and the same `AUTOMATION_TOKEN`.

## 5. Smoke test after deploy (Dan, about 10 minutes)
1. **Health:** `GET /health` gives `{"status":"ok","version":...}` with the expected version.
2. **Headers:** home page has `Content-Security-Policy`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`; no `Strict-Transport-Security` means enable HSTS in the zone (TD-011).
3. **Sign-in:** `/auth/login` goes to accounts.google.com. A PARENTS address lands on the app; any other Google account gets "Geen toegang". `/api/app/me` without a cookie gives 401.
4. **Automation:** `POST /api/automation/v1/runs` and `POST /api/delivery/v1/outbox/claim` without a token both give 401. First triage run: Meer -> Automatisering.
5. **Digest:** Sunday 07:00 Amsterdam the digest job queues one mail per parent; after delivery (07:15) each parent has one, and runs "digest" and "delivery" report ok. An item stuck "uncertain" was probably sent but not acknowledged: check the inbox first. It is never resent automatically.
5b. **Weekmail (HC-37):** approved (Dan, 2026-11-30): queued Saturday 07:00 Amsterdam, no jitter (ADR 0016). Verify `WEEKMAIL_HOUR` in src/features/my-week/domain/weekmail.ts reads 7. The job queues one mail to Dan for Monday to Sunday of the coming week (outbox `weekmail:<monday>`, at most once). **The delivery run claims daily at 07:15, so the mail leaves Saturday 07:15.** Manual check (AC 24): print preview of the mail in Gmail gives one A4 landscape page per kid. Stuck "uncertain" is never resent: check the inbox. Stop: `PAUSED=weekmail`.
6. **Wall link (HC-37):** the existing wall link gains ticking at this deploy, and the tablet needs one reload. Meer -> Mijn week (link card below the view) -> open the link on the tablet: "Mijn week" with the Loui / Edial switch appears. Revoke: the tablet shows "Deze link werkt niet meer" within the refresh interval.
7. **Invites off/on:** `npx wrangler secret put PAUSED` with `invites`: no new "invites" run report after the next 15-minute tick. Then `npx wrangler secret delete PAUSED`; the next tick publishes again.
8. **Stand-in guard:** covered by src/worker.test.ts; don't flip production vars to test it.

## 6. Kill switches (no code redeploy, secrets kept)
`PAUSED` (comma list, a secret so Git deploys don't overwrite it; ADR 0005):

| Value | Stops |
|---|---|
| `invites` | Calendar publisher job and outbox event items |
| `digest` | Sunday digest job and outbox digest mail (`digest:` targets only) |
| `weekmail` | Saturday week mail job and outbox weekmail items (`weekmail:` targets only); the digest switch does not touch it (ADR 0016) |
| `delivery` | Outbox serves nothing (`claim` empty); acks still accepted (ADR 0007) |
| `ingest` | Whole automation API (triage, backfill, plan drafts) answers 503 |
| `wall` | Wall API answers 503 |

Example: `wrangler secret put PAUSED` with `invites,ingest`. Resume: `wrangler secret delete PAUSED`. Unknown values (e.g. `invite`) are silently ignored: verify each paused area stopped. At first deploy, confirm a `PAUSED` secret survives a Git deploy.

## 7. Rollback plan
| Situation | Action | Who |
|---|---|---|
| Bad deploy (errors, broken UI) | Dashboard -> Workers -> homebrain -> Deployments -> roll back. Then revert the commit on `main` via PR | Dan |
| Bad migration or data damage | No down scripts. `npx wrangler d1 time-travel info homebrain`, then `... time-travel restore homebrain --timestamp=<before the deploy>`. Roll code back too if it needs the newer schema | Dan |
| Delivery misbehaves or outbox shows a halt review item | `PAUSED=delivery` stops all outbound. Clear the review item after checking `automation/delivery/config.json` | Dan |
| Delivery token leaked | `wrangler secret put DELIVERY_TOKEN` with a new value; update the scheduled task; `PAUSED=delivery` meanwhile | Dan |
| Invites, digest or weekmail misbehave | `PAUSED=invites`, `digest` or `weekmail`. Wrong events already sent: delete by hand in Google Calendar; the app never recreates them | Dan |
| Ingest misbehaves (bad items, prompt injection) | `PAUSED=ingest` or pause the triage run; clean up in the review queue | Dan |
| Wall link leaked | Meer -> Mijn week -> Link intrekken (`DELETE /api/app/wall/link`); create a new one for the tablet. `PAUSED=wall` stops the wall | Dan or partner |
| Automation token leaked | `wrangler secret put AUTOMATION_TOKEN` with a new value; update the scheduled run's secret. Old token stops immediately | Dan |
| Old Google OAuth secret or assistant refresh token still on the Worker | Revoke in Google (Cloud Console / account Security -> third-party access), then `wrangler secret delete` it; nothing reads them | Dan |
| Session stolen / end all | `DELETE FROM sessions` on the remote D1 (`npx wrangler d1 execute homebrain --remote --command ...`). Lock out one person: remove them from `PARENTS` | Dan |

Claude prepares commands and PRs for these; it never deploys, pushes to `main` or sets secrets.

## One-off: practice top-up of existing tests (HC-36)
Each step needs Dan's explicit yes; never automatic. How-to and response: automation/triage/RUNBOOK.md.
- [ ] Dry run first (counts only, changes nothing).
- [ ] Apply (Dan's yes after the dry run).

## One-off: parents in Settings (HC-46, ADR 0019)
Needs Dan's explicit yes; never automatic.
- [x] (done 2026-12-01: PARENTS fixed by Dan, 0028 applied live, recorded in d1_migrations id 22) In this order: (1) fix env `PARENTS` (real addresses: every entry is seeded active and receives mail and invites), (2) apply migration 0028 (`parents` table, `settings_audit` text columns) to the remote D1, (3) deploy, (4) open Meer > Instellingen > Ouders, check both addresses and switch a wrong one off or fix it. `config.json` `recipients` must still list every active parent.
