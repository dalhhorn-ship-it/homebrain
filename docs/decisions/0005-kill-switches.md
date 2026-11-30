# 0005 — Kill switches via the PAUSED variable (HC-16)

> Status: accepted · 2026-11-29 · by mission hc-phase1b (HC-16 security audit)

## Context
The release PRD (docs/specs/hc-phase1b-release.md, AC 6) asks for a rollback plan that can switch invites and ingest off and revoke the wall link. The audit found no switch for this: the only way to stop the invite publisher, the digest or the automation API was deleting secrets. Deleting `GOOGLE_ASSISTANT_REFRESH_TOKEN` is destructive (a new one needs the Google consent flow again) and deleting `AUTOMATION_TOKEN` means re-sharing a new token with the scheduled run.

## Decision
One optional string, `PAUSED`, read on every request and cron tick (src/env.ts `paused`, `jobPaused`). Comma-separated, case-insensitive values:

| Value | Effect | Where |
|---|---|---|
| `invites` | the `invites` cron job is skipped (no calendar writes) | src/worker.ts scheduled loop |
| `digest` | the `sunday-digest` cron job is skipped | src/worker.ts scheduled loop |
| `ingest` | `/api/automation/v1/*` answers 503 `paused` after the token check | src/platform/app.ts |
| `wall` | `/api/wall/*` answers 503 `paused` | src/platform/app.ts |
| `weekmail` | the `weekmail` cron job (Saturday week mail, ADR 0016) is skipped and `outbox/claim` hides `weekmail:` mail; `digest` then hides only `digest:` mail, so each stops only its own mail | src/worker.ts scheduled loop, src/features/delivery/server.ts |

Set it as a Worker **secret** (`wrangler secret put PAUSED`), not in wrangler.jsonc `vars`, so a later Git deploy does not overwrite it; remove it with `wrangler secret delete PAUSED`. Unknown values are ignored. Unset means everything runs.

## Consequences
- Pausing needs no code change or redeploy of code, and keeps every secret intact.
- A skipped job logs `job_paused` with the job name only (safe logger).
- Pausing `wall` keeps the token; revoking the link is separate (Meer -> wall link -> revoke, `DELETE /api/app/wall/link`).
- Tests: src/killswitch.test.ts.
