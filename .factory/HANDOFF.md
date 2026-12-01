# Handoff — 2026-12-01 (evening) — HC-48..50 built, automations live except delivery

## State
- main = 657ffb7 (HC-46 parents in Settings, HC-47 "Alle kinderen"; 0028 live, d1_migrations id 22). Work branch `claude/beautiful-babbage-m13cia`. Push to main only after Dan's yes (squash, `Review: ship`, gate.py; keep main's HANDOFF.md).
- Automations: env `homebrain` (host homebrain.dalhhorn.workers.dev, APP_URL, both tokens as network secrets with path prefixes). Routines: triage trig_01CohGDBbWkK8WjisRqX61Ks 06:24 (works), delivery trig_01C3VLqdpRbPHJEko4ZGoAUM 07:15 DISABLED until the new build is live and table `parents` shows only Dan active (it was empty: seeds on first request). Env `homebrain-delivery` unused.
- Incident 2026-12-01: delivery invited partner@voorbeeld.nl (placeholder env PARENTS) on 28 Family events; removed (notifications off); Dan fixed PARENTS.
- HC-48..50 (PRD mijn-week-tab-print-margins-theme, approved): built in worktree branch worktree-agent-a68f7f1ff1cae7c79 (bb34a5d); new suite green, but 29 older locked tests (8 files) still open "Mijn week" from Meer -> test-writer must repoint them to the new tab, then reviewer, then Dan's yes. Print cause: dialog "Margins: none"; hint added.
- New agent `ux-ui-designer` (Dan 2026-12-01): always for larger UI/UX features, after PRD, before test-writer (AGENT-ROUTING).
- Open for Dan: SENDER_ALLOWLIST (+ his own address?), parent B, TD-013 token length, live Worker build lag (check Cloudflare), delete GOOGLE_*/ADAPTERS secrets and env homebrain-delivery.

## How to work here
- PRD gate; exemptions dated (.factory/prd-exemption). Never edit tests/acceptance/** yourself; never hand-write admitted entries. Builder builds from PRD + CONTRACT.md without reading tests (second reading).
- Other sessions push to main: fetch before ids/squash. DEPLOY-CHECKLIST sits near the 3000-token doc budget; this note counts toward the 2500 always-loaded budget: keep it short.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
