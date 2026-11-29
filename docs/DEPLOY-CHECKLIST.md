# Deploy checklist and rollback plan

> For Dan, first production deploy and every later one. Names only, never values. Sources: src/env.ts (every binding and secret), wrangler.jsonc, docs/decisions/0003-threat-model.md, docs/decisions/0005-kill-switches.md. Security audit: docs/security/audit-2026-11-29.md. Production deploys only go through git -> Cloudflare (`ship` skill); nobody runs `wrangler deploy` by hand.

## 1. Accounts and one-time setup (Dan)
- [ ] Cloudflare account exists (confirmed 2026-11-29).
- [ ] D1 database: `npx wrangler d1 create homebrain`, then put the returned id in wrangler.jsonc `database_id`. It is still the placeholder `00000000-...`. Commit this through a PR.
- [ ] Google Cloud OAuth client (web) for sign-in: scopes `openid email`, redirect URI `<APP_URL>/auth/callback`.
- [ ] Assistant Google account consent for the app: scopes `calendar.events` and `gmail.send` only (T14). Gives the refresh token.
- [ ] **Cloudflare Git integration: Dan, at first deploy.** Workers -> homebrain -> Settings -> Builds -> connect `dalhhorn-ship-it/homebrain`, production branch `main`, build command `npm run build` (the default deploy command `npx wrangler deploy` is fine).
- [ ] Custom domain or workers.dev hostname chosen. This becomes `APP_URL`.

## 2. Config (names only)
Plain vars, already in wrangler.jsonc. Check them, don't change them:

| Var | Production value | Why |
|---|---|---|
| `ENVIRONMENT` | `production` | Anything other than `development`/`test` counts as production (fail closed, TD-003) |
| `ADAPTERS` | `google` | `standin` in production makes every request answer 503 (T15) |
| `AUTH_PROVIDER` | `google` | Same |
| `OFFICE_HOURS` | `08:30-17:30` | Work-calendar busy check |

Secrets: set with `npx wrangler secret put <NAME>` (or the dashboard). Never in wrangler.jsonc, never in git:

| Secret | Required | What |
|---|---|---|
| `PARENTS` | yes | JSON `[{"email": "...", "owner": "Dan"}, {"email": "...", "owner": "Partner"}]`. Empty or malformed means nobody can sign in and invites refuse to run |
| `SENDER_ALLOWLIST` | yes | Comma list of school sender addresses or `@domain`. Empty means every mail is skipped |
| `AUTOMATION_TOKEN` | yes | `openssl rand -base64 32`. The same value goes in the scheduled triage run's secret store. Missing means the automation API answers 401 to everything |
| `GOOGLE_CLIENT_ID` | yes | OAuth client id. Without it, `/auth/login` answers 503 |
| `GOOGLE_CLIENT_SECRET` | yes | OAuth client secret |
| `GOOGLE_ASSISTANT_REFRESH_TOKEN` | yes | Assistant account refresh token (calendar invites + digest mail) |
| `WORK_EMAIL_DAN` | yes, for work invites | Dan's work address, the only extra allowed invite recipient (T9, T10) |
| `APP_URL` | yes | `https://<host>`, no trailing slash. Used for the OAuth redirect, the Origin check and links in the digest and invites |
| `PAUSED` | no (unset) | Kill switch, see section 6. Keep it unset in normal operation |

There is **no session secret**: session ids are random 256-bit values and only their SHA-256 is stored in D1. To end every session, see section 7.

## 3. Database
- [ ] Apply migrations **before** the code that needs them goes live: `npx wrangler d1 migrations apply homebrain --remote`. The Git build does not apply them. Migrations are forward-only and additive (new tables or columns), so the previous code version still runs against the new schema.
- [ ] Check: `npx wrangler d1 migrations list homebrain --remote` shows nothing pending.

## 4. Go / no-go (all must be yes)
- [ ] **Google sign-in implemented**: `googleProvider.complete` (src/features/auth/provider.ts) does the token exchange and ID-token checks (signature, `aud`, `iss`, `exp`, `email_verified`), with tests. **Today it is a parked stub: NO-GO.**
- [ ] **Google Calendar adapter and Gmail sender implemented** (src/features/invites/domain/adapter.ts, src/features/digest/sender.ts). **Today they throw on every call: NO-GO for invites and digest** (or deploy with `PAUSED=invites,digest`).
- [ ] `python3 scripts/metrics.py test` and `bash scripts/check.sh` green on the commit being deployed.
- [ ] No open high or medium security finding (docs/security/).
- [ ] Every secret in section 2 is set; `database_id` is real; migrations applied.
- [ ] The 2027-28 school holiday dates have been checked.
- [ ] The scheduled triage run has the Gmail connector and the same `AUTOMATION_TOKEN`.

## 5. Smoke checks after deploy (Dan, about 10 minutes)
1. **Health**: `GET /health` gives `{"status":"ok","version":...}` with the expected version.
2. **Headers**: the home page response has `Content-Security-Policy`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`. Also check `Strict-Transport-Security`; if it is missing, enable HSTS in the Cloudflare zone (TD-011).
3. **Sign-in**: `/auth/login` goes to accounts.google.com. Signing in with a PARENTS address lands on the app. A non-listed Google account gets "Geen toegang". `/api/app/me` without a cookie gives 401.
4. **Automation**: `POST /api/automation/v1/runs` without a token gives 401. The first scheduled triage run shows up under Meer -> Automatisering.
5. **Digest**: on Sunday after 19:00 Amsterdam time, each parent has one digest and the run report "digest" is ok.
6. **Wall link**: Meer -> create the wall link, open it on the tablet, dates appear. Revoke it: the tablet shows "Link is niet meer geldig" within the refresh interval.
7. **Invites switch off/on**: `npx wrangler secret put PAUSED` with value `invites`. No new "invites" run report appears after the next 15-minute tick. Then `npx wrangler secret delete PAUSED` and the next tick publishes again.
8. **Stand-in guard**: covered by src/worker.test.ts. Don't flip production vars to test it.

## 6. Kill switches (no redeploy of code, secrets kept)
`PAUSED` is a comma list, set as a secret so Git deploys don't overwrite it (ADR 0005):

| Value | Stops |
|---|---|
| `invites` | Calendar publisher job (no creates, updates or cancels) |
| `digest` | Sunday digest job |
| `ingest` | Whole automation API (triage, backfill, plan drafts) answers 503 |
| `wall` | Wall API answers 503 |

Example: `npx wrangler secret put PAUSED` with value `invites,ingest`. To resume: `npx wrangler secret delete PAUSED`.

After setting `PAUSED`, verify every paused area actually stopped: unknown values (for example `invite`) are silently ignored. At the first deploy, confirm that `PAUSED` set as a secret survives a Git deploy.

## 7. Rollback plan
| Situation | Action | Who |
|---|---|---|
| Bad deploy (errors, broken UI) | Cloudflare dashboard -> Workers -> homebrain -> Deployments -> roll back to the previous version. Then revert the commit on `main` through a PR, so the next Git build does not bring it back | Dan |
| Bad migration or data damage | Migrations have no down scripts (forward-only by design). Restore D1 with Time Travel: `npx wrangler d1 time-travel restore homebrain --timestamp=<before the deploy>` (check `time-travel info` first). Roll the code back too if it needs the newer schema | Dan |
| Invites or digest misbehave | `PAUSED=invites` or `PAUSED=digest` (section 6). Wrong events already sent: delete them by hand in Google Calendar; the app marks them hidden and never recreates them | Dan |
| Ingest misbehaves (bad items, prompt injection) | `PAUSED=ingest`, or pause the scheduled triage run. Clean up through the review queue | Dan |
| Wall link leaked | Meer -> wall link -> revoke (`DELETE /api/app/wall/link`). Create a new link for the tablet. `PAUSED=wall` stops the wall entirely | Dan or partner |
| Automation token leaked | `npx wrangler secret put AUTOMATION_TOKEN` with a new value, and update the scheduled run's secret. The old token stops working immediately | Dan |
| OAuth client secret leaked | Reset the secret in Google Cloud Console, then `wrangler secret put GOOGLE_CLIENT_SECRET` | Dan |
| Assistant refresh token leaked | Revoke the app's access in the assistant Google account (Security -> third-party access), give consent again, `wrangler secret put GOOGLE_ASSISTANT_REFRESH_TOKEN` | Dan |
| Session stolen / end all sessions | `npx wrangler d1 execute homebrain --remote --command "DELETE FROM sessions"`. To lock out one person, remove them from `PARENTS`: that takes effect on their next request | Dan |

Claude can prepare commands and PRs for any of these. It never deploys, pushes to `main` or sets secrets.
