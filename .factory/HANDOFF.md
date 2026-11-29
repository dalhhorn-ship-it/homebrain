# Handoff — 2026-11-29 ~20:30 — first production setup of the app (homebrain Worker)

## Task
Dan is setting up the Parent OS app for the first live run. Claude guides click-by-click; Dan runs wrangler on his Mac (no Cloudflare creds here; this sandbox cannot reach *.workers.dev).

## Done (Dan, 2026-11-29)
- D1 `homebrain` created (id in wrangler.jsonc via PR #7, merged 9167a40). Migrations: Dan told to run `npx wrangler d1 migrations apply homebrain --remote` from a clone; not confirmed.
- Secrets on Worker `homebrain`: APP_URL (https://homebrain.dalhhorn.workers.dev), AUTOMATION_TOKEN, DELIVERY_TOKEN, PARENTS, SENDER_ALLOWLIST, ACCESS_TEAM_DOMAIN (noisy-block-7b63.cloudflareaccess.com), ACCESS_AUD. WORK_EMAIL_DAN comes later (optional in code). GOOGLE_CLIENT_* retired (ADR 0007/HC-20b) and should be deleted.
- Cloudflare Access: app "homebrain - Cloudflare Workers" (policy Parents, Allow) + bypass app "homebrain" with 5 paths (health, wall, api/wall, api/automation/v1, api/delivery/v1).
- Git build connected for homebrain (root dir empty, main, npm run build).

## Open
- LIVE ERROR 1101 (Worker threw exception) on homebrain.dalhhorn.workers.dev. Locally `wrangler dev` with prod vars works (/health 200, / 200, /api/app/me 401), so suspect a live secret value or a stale first deploy. Asked Dan for `npx wrangler tail homebrain --format pretty` output and which URL failed.
- copilothome (landing) Workers Build fails in <1s on PR branches: project settings, not code. Ask Dan for build log screenshot.
- Remaining checklist (docs/DEPLOY-CHECKLIST.md s1): assistant calendars + Drive folder ids into automation/*/config.json, scheduled triage + delivery tasks, dry run.

## Watch out
- Dan: plain words, one recommendation. Don't infer pronouns.
- Dan asked Claude to merge PRs to main in this session (PR #7); gate needs a `Review: ship` trailer from the reviewer.
