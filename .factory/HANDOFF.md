# Handoff — 2026-12-01 (evening) — HC-48..50 on main (a82a835); automations live

## State
- main = 657ffb7 (HC-46 parents in Settings, HC-47 "Alle kinderen"; 0028 live, d1_migrations id 22). Work branch `claude/beautiful-babbage-m13cia`. Push to main only after Dan's yes (squash, `Review: ship`, gate.py; keep main's HANDOFF.md).
- Automations: env `homebrain` (host homebrain.dalhhorn.workers.dev, APP_URL, both tokens as network secrets with path prefixes). Routines: triage trig_01CohGDBbWkK8WjisRqX61Ks 06:24 (works), delivery trig_01C3VLqdpRbPHJEko4ZGoAUM 07:15 DISABLED until the new build is live and table `parents` shows only Dan active (it was empty: seeds on first request). Env `homebrain-delivery` unused.
- Incident 2026-12-01: delivery invited partner@voorbeeld.nl (placeholder env PARENTS) on 28 Family events; removed (notifications off); Dan fixed PARENTS.
- HC-48..50 built + UX majors fixed (ux-ui-designer review), acceptance 689/689, Review: ship. Waiting for Dan's yes to squash to main.
- New agent `ux-ui-designer` (Dan 2026-12-01): always for larger UI/UX features, after PRD, before test-writer (AGENT-ROUTING).
- Open for Dan: SENDER_ALLOWLIST (+ his own address?), parent B, TD-013 token length, live Worker build lag (check Cloudflare), delete GOOGLE_*/ADAPTERS secrets and env homebrain-delivery.

## How to work here
- PRD gate; exemptions dated (.factory/prd-exemption). Never edit tests/acceptance/** yourself; never hand-write admitted entries. Builder builds from PRD + CONTRACT.md without reading tests (second reading).
- Other sessions push to main: fetch before ids/squash. DEPLOY-CHECKLIST sits near the 3000-token doc budget; this note counts toward the 2500 always-loaded budget: keep it short.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
- main = a82a835 (HC-48..50). parents table live = only Dan active (HC-46 live). Delivery trigger RE-ENABLED 2026-12-01 evening.
- main = 4a7315e (minor UX fixes). SENDER_ALLOWLIST now includes Dan's address; manual triage 19:29 processed Klassenbrief 9+10: 11 Dates, 22 cards, 12 review, 7 tests (Dec-Mar). Possible duplicate: Topografie Groningen 7 Dec existed before.
- 2026-12-01 20:xx live data fix (Dan asked): groups += 'Groep 6' -> loui (triage saw 'groep 6', only 'Groep 6B' existed, so kid was null and dedup missed). Deleted old duplicate tests Topografie Groningen 7 Dec + Engels song 5 16 Dec (Nov 30, 1 practice card each) and their links; KB9/10 items (11 dates, 22 cards) set to Loui. 12 unknown_group review items left open for Dan to approve. Root cause for a TD/PRD: dedup key includes kid, so kid-less vs kid duplicates slip through.
- HC-51/52 (PRD triage-near-duplicates, design docs/design/triage-near-duplicates, ADR 0020): built + review fixes (2e463ce), acceptance 705/705, Review: ship. Migration 0029_review_payload.sql NOT live. A doc-budget fixer (BACKLOG >3000, INDEX-SPECS >2000) is running in a worktree; after it: gate, then ask Dan yes for push + 0029.
