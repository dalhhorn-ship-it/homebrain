# Handoff — 2026-11-29 ~21:15 — first production setup (homebrain Worker)

## Task
Dan sets up Parent OS live. Claude guides click-by-click in plain Dutch; Dan runs wrangler on his Mac. Give every terminal command with its folder (`cd ~ && ... --name homebrain` works anywhere; Dan's clone path unknown).

## Done today
- 1101 gone. Sign-in debugged: Access works; re-setting ACCESS_TEAM_DOMAIN fixed JWT verification (/api/app/me went 401 -> 403). 403 = email not in PARENTS. Dan was given the exact PARENTS JSON (owner must be exactly "Dan"/"Partner"); not yet confirmed working.
- Diagnostic log `auth_access_denied {code}` in appGuard (merged to main f6e8380, TD-031: remove/narrow later). Safe logger drops unknown field names: use `code`.
- docs/automations-setup.md: Dutch guide + copy-paste prompts for scheduled tasks (backfill once, triage 06:30, delivery 07:15).
- Workers Builds deploys main automatically (~1 min). Cloudflare MCP `workers_get_worker_code` can confirm live code.

## Open
- Confirm login works after PARENTS. Then UI: on 403 show "Geen toegang" instead of the login screen (needs PRD; button looked broken because of this).
- Automations: config.json placeholders (Drive folder id, calendar ids, addresses), cloud env network + APP_URL/AUTOMATION_TOKEN/DELIVERY_TOKEN vars (two bearer tokens on one host, so env vars, not a per-host network secret), delivery DRY-RUN + G1–G3.
- Migrations `npx wrangler d1 migrations apply homebrain --remote` not confirmed.
- Branch claude/laughing-cerf-dh4b59 has docs commits (index, this note, setup guide) not on main.
- copilothome landing build failing on PR branches (settings), unchanged.

## Watch out
- Dan: plain words, one recommendation. Don't infer pronouns.
- Pushing to main: Dan asked for it this session; gate wants a `Review: ship` trailer (reviewer agent) on the merge commit.
