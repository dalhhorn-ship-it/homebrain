# Deploy checklist and rollback plan

> For Dan, first production deploy and every later one. Names only, never values. Sources: src/env.ts (every binding and secret), wrangler.jsonc, docs/decisions/0003-threat-model.md, docs/decisions/0005-kill-switches.md. Security audit: docs/security/audit-2026-11-29.md. Production deploys only go through git -> Cloudflare (`ship` skill); nobody runs `wrangler deploy` by hand.

## 1. Accounts and one-time setup (Dan)
- [ ] Cloudflare account exists (confirmed 2026-11-29).
- [ ] D1 database: `npx wrangler d1 create homebrain`, then put the returned id in wrangler.jsonc `database_id`. It is still the placeholder `00000000-...`. Commit this through a PR.
- [ ] **Cloudflare Access application (HC-20b, ADR 0007; replaces the Google OAuth client, which is no longer needed):** Zero Trust -> Access -> Applications -> self-hosted, on the app hostname.
  - Policy "Allow": include emails = the two parent addresses only. Login method: one-time PIN. Session duration 30 days.
  - Bypass policies (Bypass, everyone) for these paths only: `/health`, `/wall` and its assets, `/api/wall/*`, `/api/automation/v1/*`, `/api/delivery/v1/*`. They keep their own credentials (wall link token, `AUTOMATION_TOKEN`, `DELIVERY_TOKEN`).
  - Enable Access on the workers.dev URL and on preview URLs (Workers -> homebrain -> Settings -> Domains & Routes), or they serve 401 for everything under `/api/app/*`.
  - Copy the team domain (`<team>.cloudflareaccess.com`) into `ACCESS_TEAM_DOMAIN` and the application's AUD tag into `ACCESS_AUD`. Missing either means every sign-in answers 401.
  - The SPA shell (static assets) is protected by Access at the edge only; the Worker does not verify it. Only `/api/app/*` is verified by the Worker.
  - Check: a signed-in parent sees the app; a stranger's email gets the Access block page; `curl <APP_URL>/api/app/me` without Access answers 401.
- [ ] **Delivery run (ADR 0007, replaces the refresh token):** the assistant account has the Google Calendar and Gmail connectors. Create the scheduled task "Parent OS delivery" with the instructions in `automation/delivery/PROMPT.md`, the tools in `automation/delivery/config.json`, and `APP_URL` + `DELIVERY_TOKEN` as its secrets. Schedule: daily after the triage run, plus once around 19:30 on Sunday (after the 19:00 digest job).
- [ ] **G1 Gmail send check:** from the delivery task, send one mail to yourself with the Gmail send tool (the dry run only makes a draft). If send is missing, delivery moves to ADR 0007 option 4 (Apps Script) or Email Routing for the digest.
- [ ] **G2 tool restriction check:** open the scheduled task and confirm it can use only the tools in `automation/delivery/config.json` (Calendar list/get/create/update/delete, Gmail send and draft, the outbox script). Ask it to read a mail and to search Drive: both must fail. Same for the triage task: no Calendar write, no send. If the tools cannot be restricted per task, delivery moves to option 4. Confirm the exact tool names while doing this and fix `config.json`.
- [ ] **G3 calendar sharing (Dan):** (1) In the assistant account's Google Calendar create two calendars, "Familie" and "Werk-uitnodigingen". (2) Share each with edit rights ("Make changes to events") with the assistant account, and share any parent calendar that is written to directly the same way. (3) Copy the two calendar ids (Settings -> Integrate calendar) into `calendars.family` and `calendars.work` in `automation/delivery/config.json`, the two parent addresses into `recipients` and Dan's work address into `workAttendee`. The delivery run refuses to start while a `REPLACE_WITH_` value is left.
- [ ] **Drive input folder (HC-20c, Dan):** in the assistant account's Drive create one folder "Parent OS input" and share it with the two parents only (edit rights so they can drop files in; nobody else). Copy its id (the last part of the folder URL) into `drive.folderId` in `automation/triage/config.json` (placeholder `REPLACE_WITH_DRIVE_FOLDER_ID`). Confirm the Drive tool names in the triage task (read-only: search, metadata, read content). The Drive tools can reach the whole Drive and only the prompt limits them to one folder, so the assistant account's Drive must hold nothing but this input folder. Drop one test file and check it shows up in review after a triage run.
- [ ] **Delivery dry run:** run the task once with `DRY-RUN` in its instructions (one test event on the assistant calendar, found by its marker and deleted, one unsent draft). The run report "delivery" shows `dryRunEvents: 1, dryRunDrafts: 1`. Only then switch on the schedule.
- [ ] **Cloudflare Git integration: Dan, at first deploy.** Workers -> homebrain -> Settings -> Builds -> connect `dalhhorn-ship-it/homebrain`, production branch `main`, build command `npm run build` (the default deploy command `npx wrangler deploy` is fine).
- [ ] Custom domain or workers.dev hostname chosen. This becomes `APP_URL`.

## 2. Config (names only)
Plain vars, already in wrangler.jsonc. Check them, don't change them:

| Var | Production value | Why |
|---|---|---|
| `ENVIRONMENT` | `production` | Anything other than `development`/`test` counts as production (fail closed, TD-003) |
| `ADAPTERS` | `google` | `standin` in production makes every request answer 503 (T15). Nothing reads it for delivery any more (ADR 0007), but the guard still checks it until TD-023 is done |
| `AUTH_PROVIDER` | `access` | Cloudflare Access sign-in. `standin` works only when `ENVIRONMENT` is development or test |
| `OFFICE_HOURS` | `08:30-17:30` | Work-calendar busy check |

Secrets: set with `npx wrangler secret put <NAME>` (or the dashboard). Never in wrangler.jsonc, never in git:

| Secret | Required | What |
|---|---|---|
| `PARENTS` | yes | JSON `[{"email": "...", "owner": "Dan"}, {"email": "...", "owner": "Partner"}]`. Empty or malformed means nobody can sign in and invites refuse to run |
| `SENDER_ALLOWLIST` | yes | Comma list of school sender addresses or `@domain`. Empty means every mail is skipped |
| `DELIVERY_TOKEN` | yes | `openssl rand -base64 32` (32+ characters, different from `AUTOMATION_TOKEN`; equal or short means the delivery API answers 401 to everything). The same value goes in the scheduled delivery run's secret store (ADR 0007) |
| `AUTOMATION_TOKEN` | yes | `openssl rand -base64 32`. The same value goes in the scheduled triage run's secret store. Missing means the automation API answers 401 to everything |
| `ACCESS_TEAM_DOMAIN` | yes | Access team domain, e.g. `<team>.cloudflareaccess.com` (a plain var is fine, it is not secret). Missing means 401 |
| `ACCESS_AUD` | yes | AUD tag of the Access application. Missing means 401 |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | no | Retired by HC-20b: kept unused in the code, do not set them |
| `GOOGLE_ASSISTANT_REFRESH_TOKEN` | no | Retired by ADR 0007: invites and the digest go through the outbox and the delivery run, not through a refresh token. Do not set it |
| `WORK_EMAIL_DAN` | yes, for work invites | Dan's work address, the only extra allowed invite recipient (T9, T10) |
| `APP_URL` | yes | `https://<host>`, no trailing slash. Used for the OAuth redirect, the Origin check and links in the digest and invites |
| `PAUSED` | no (unset) | Kill switch, see section 6. Keep it unset in normal operation |

There is **no session secret**: session ids are random 256-bit values and only their SHA-256 is stored in D1. To end every session, see section 7.

## 3. Database
- [ ] Apply migrations **before** the code that needs them goes live: `npx wrangler d1 migrations apply homebrain --remote`. The Git build does not apply them. Migrations are forward-only and additive (new tables or columns), so the previous code version still runs against the new schema.
- [ ] Check: `npx wrangler d1 migrations list homebrain --remote` shows nothing pending.

## 4. Go / no-go (all must be yes)
- [ ] **Google sign-in implemented**: `googleProvider.complete` (src/features/auth/provider.ts) does the token exchange and ID-token checks (signature, `aud`, `iss`, `exp`, `email_verified`), with tests. **Today it is a parked stub: NO-GO.**
- [ ] **Delivery set up** (ADR 0007): `DELIVERY_TOKEN` set, scheduled delivery task created, G1, G2, G3 and the dry run done (section 1). Without it nothing leaves the app: the outbox just fills up (the digest expires after 24 h). Deploy with `PAUSED=delivery` until then if you want the queue to stay quiet.
- [ ] `python3 scripts/metrics.py test` and `bash scripts/check.sh` green on the commit being deployed.
- [ ] No open high or medium security finding (docs/security/).
- [ ] Every secret in section 2 is set; `database_id` is real; migrations applied.
- [ ] The 2027-28 school holiday dates have been checked.
- [ ] The scheduled triage run has the Gmail connector and the same `AUTOMATION_TOKEN`.

## 5. Smoke checks after deploy (Dan, about 10 minutes)
1. **Health**: `GET /health` gives `{"status":"ok","version":...}` with the expected version.
2. **Headers**: the home page response has `Content-Security-Policy`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`. Also check `Strict-Transport-Security`; if it is missing, enable HSTS in the Cloudflare zone (TD-011).
3. **Sign-in**: `/auth/login` goes to accounts.google.com. Signing in with a PARENTS address lands on the app. A non-listed Google account gets "Geen toegang". `/api/app/me` without a cookie gives 401.
4. **Automation**: `POST /api/automation/v1/runs` without a token gives 401, and `POST /api/delivery/v1/outbox/claim` too (the automation token must not open it either). The first scheduled triage run shows up under Meer -> Automatisering.
5. **Digest**: on Sunday after 19:00 Amsterdam time the digest job queues one mail per parent; after the delivery run (about 19:30) each parent has one digest and the run reports "digest" and "delivery" are ok. An item stuck as "uncertain" was probably sent but not acknowledged: check the inbox before doing anything, it is never resent automatically.
6. **Wall link**: Meer -> create the wall link, open it on the tablet, dates appear. Revoke it: the tablet shows "Link is niet meer geldig" within the refresh interval.
7. **Invites switch off/on**: `npx wrangler secret put PAUSED` with value `invites`. No new "invites" run report appears after the next 15-minute tick. Then `npx wrangler secret delete PAUSED` and the next tick publishes again.
8. **Stand-in guard**: covered by src/worker.test.ts. Don't flip production vars to test it.

## 6. Kill switches (no redeploy of code, secrets kept)
`PAUSED` is a comma list, set as a secret so Git deploys don't overwrite it (ADR 0005):

| Value | Stops |
|---|---|
| `invites` | Calendar publisher job (no new items) and the outbox stops serving event items |
| `digest` | Sunday digest job and the outbox stops serving mail items |
| `delivery` | The outbox serves nothing (`claim` returns an empty list); acks are still accepted so in-flight items settle (ADR 0007) |
| `ingest` | Whole automation API (triage, backfill, plan drafts) answers 503 |
| `wall` | Wall API answers 503 |

Example: `npx wrangler secret put PAUSED` with value `invites,ingest`. To resume: `npx wrangler secret delete PAUSED`.

After setting `PAUSED`, verify every paused area actually stopped: unknown values (for example `invite`) are silently ignored. At the first deploy, confirm that `PAUSED` set as a secret survives a Git deploy.

## 7. Rollback plan
| Situation | Action | Who |
|---|---|---|
| Bad deploy (errors, broken UI) | Cloudflare dashboard -> Workers -> homebrain -> Deployments -> roll back to the previous version. Then revert the commit on `main` through a PR, so the next Git build does not bring it back | Dan |
| Bad migration or data damage | Migrations have no down scripts (forward-only by design). Restore D1 with Time Travel: `npx wrangler d1 time-travel restore homebrain --timestamp=<before the deploy>` (check `time-travel info` first). Roll the code back too if it needs the newer schema | Dan |
| Delivery run misbehaves or the outbox shows a halt review item | `PAUSED=delivery` stops everything outbound at once; a refused echo halts the outbox by itself (clear the review item after checking `automation/delivery/config.json`) | Dan |
| Delivery token leaked | `npx wrangler secret put DELIVERY_TOKEN` with a new value and update the scheduled task; `PAUSED=delivery` meanwhile. It can claim app-rendered items (titles, digest text) but cannot change Dates | Dan |
| Invites or digest misbehave | `PAUSED=invites` or `PAUSED=digest` (section 6). Wrong events already sent: delete them by hand in Google Calendar; the app marks them hidden and never recreates them | Dan |
| Ingest misbehaves (bad items, prompt injection) | `PAUSED=ingest`, or pause the scheduled triage run. Clean up through the review queue | Dan |
| Wall link leaked | Meer -> wall link -> revoke (`DELETE /api/app/wall/link`). Create a new link for the tablet. `PAUSED=wall` stops the wall entirely | Dan or partner |
| Automation token leaked | `npx wrangler secret put AUTOMATION_TOKEN` with a new value, and update the scheduled run's secret. The old token stops working immediately | Dan |
| OAuth client secret leaked | Reset the secret in Google Cloud Console, then `wrangler secret put GOOGLE_CLIENT_SECRET` | Dan |
| Assistant refresh token leaked | Revoke the app's access in the assistant Google account (Security -> third-party access), give consent again, `wrangler secret put GOOGLE_ASSISTANT_REFRESH_TOKEN` | Dan |
| Session stolen / end all sessions | `npx wrangler d1 execute homebrain --remote --command "DELETE FROM sessions"`. To lock out one person, remove them from `PARENTS`: that takes effect on their next request | Dan |

Claude can prepare commands and PRs for any of these. It never deploys, pushes to `main` or sets secrets.
