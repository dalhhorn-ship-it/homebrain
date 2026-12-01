# Handoff — 2026-12-01 — sweep + HC-41..43 pushed to main (1e854e5); deploy watched

## State
- main = 1e854e5 (squash of this branch, `Review: ship`, gate PASS). Before it: 62e80cc (other session: HC-40 wall "Allebei" + Meer "Mijn week"). Migration 0027 (cards.prev_column) applied live 2026-12-01 and recorded in d1_migrations (id 21). Work branch `claude/beautiful-babbage-m13cia` merged with main.
- This branch's items were renumbered after the HC-40 collision: HC-41 check.sh reuse, HC-42 docs index split, HC-43 untick to previous column + wall tag colours + a11y; TD-052 (split project-health self-tests so app commits also get a fast check), TD-053 (untick of an already-open card).
- Live Worker still runs the 2026-11-30 build (no HC-40/41-43 markers): Dan to check the Cloudflare build log.
- Automations setup (Dan 2026-12-01): env `homebrain` (triage; this session runs on it) and env `homebrain-delivery` (env_01JEfpewuqpTQhx2ob3c4mPd) both allow homebrain.dalhhorn.workers.dev with APP_URL + placeholder token var. Dan adds the network secrets (Authorization: Bearer AUTOMATION_TOKEN / DELIVERY_TOKEN) himself in env settings (request_credential refused in this session). Config on branch: family calendar id, parent A dalhhorn@gmail.com, work invites off (empty work/workAttendee), Drive folder = Key docs. Missing: parent B address. Triage token VERIFIED 2026-12-01 09:04 (processed-check 200 from a fresh session on env homebrain). DELIVERY_TOKEN VERIFIED too (404 not_found on an unknown path = auth passed), but Dan saved it in env `homebrain` (path prefix /api/delivery/v1), not in `homebrain-delivery` (which has no secret). Asked Dan to move it to homebrain-delivery (recommended) or keep both in homebrain. Earlier: fresh test sessions got 401 from the app (Access bypass OK: JSON 401 from the app) -> token value differs from the Worker secret (or not injected); advised Dan to generate new tokens and set the SAME value on the Worker (wrangler secret put) and in the env secret. Test = new haiku session on the env running processed-check / delivery probe. Then: config to main (Dan's yes), delivery DRY-RUN, manual triage, then create_trigger triage + delivery with only their connectors. Dan switched connectors to the assistant account (this session still sees his own Drive).
- Waiting for Dan: TD-013 (is live AUTOMATION_TOKEN >= 32 chars? then enforce); GOAL 19 Dec vs M1 18 Dec; HC-33 tick; LP-1/LP-2 state; delete unused Worker secrets GOOGLE_* and ADAPTERS.
- Status overview for Dan given 2026-11-30: reviews work and catch real bugs (3 of 3 rounds today found must-fixes); second reading was broken until TD-028; retro never run; issue ledger/runner unused; main agent ~half of tokens.

## How to work here
- PRD gate; exemptions are dated and lapse overnight. Never edit tests/acceptance/** yourself (test-writer); NEVER hand-write admitted entries. Second reading: `acceptance.py admit <slug> --reference-dir <full tree>`.
- Other sessions push to main too: fetch before numbering backlog/TD ids and before building a squash.
- Agent worktrees: `git reset --hard claude/beautiful-babbage-m13cia`, symlink node_modules. One agent at a time for acceptance.py map/admit.
- Keep this note short. Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.

## Automations progress 2026-12-01 09:22
- Tokens: both live in env `homebrain` (path prefixes /api/automation/v1/ and /api/delivery/v1); env `homebrain-delivery` unused (no secret). Node clients now re-exec with NODE_USE_ENV_PROXY=1 (6dd587a) - without it cloud runs got 401.
- Delivery DRY-RUN OK (connectors = dan.assistant.ai@gmail.com; event create/find/delete OK, draft OK, finish ok). Config: family cal id, recipients [dalhhorn@gmail.com] only, work off.
- Manual triage OK end-to-end: 12 Dates, 24 review items, uitjes.md stored; 2 class letters forwarded from Dan's address skipped (not in SENDER_ALLOWLIST, Worker var). Asked Dan whether to add his address.
- Next: Dan's yes to push config + proxy fix to main (scheduled runs clone main), then create_trigger: triage daily ~06:2x Europe/Amsterdam (connectors Gmail, Drive), delivery daily 07:15 (Calendar, Gmail), env homebrain, create_new_session_on_fire.

## Scheduled tasks 2026-12-01 10:28 (Dan: "aan")
- main = 1335f26 (automation config + proxy fix + PROMPT empty-means-off; Review: ship, gate PASS).
- Created: trig_01CohGDBbWkK8WjisRqX61Ks "homebrain triage (daily)" 06:24 Europe/Amsterdam; trig_01C3VLqdpRbPHJEko4ZGoAUM "homebrain delivery (daily)" 07:15. Fresh session per fire, env homebrain.
- WARNING: they store NO connectors (this session could not pass any; per-trigger connector choice not offered via tool). Dan must open each in the claude.ai routines UI and add connectors (triage: Gmail + Google Drive; delivery: Google Calendar + Gmail) and check repo homebrain + env homebrain. Until then runs have no Gmail/Calendar tools. First runs 2026-12-02.
- 13:19 Dan added connectors (both tasks have Gmail, Google-Calendar, Google-Drive) and fired both by hand: both ran but the repo was NOT checked out (/home/user empty) -> nothing done. Dan must add repository dalhhorn-ship-it/homebrain as source in each routine (UI). Runs use Opus (~$0.2/run); suggested Sonnet in the routine UI.

## 2026-12-01 13:4x INCIDENT + HC-46/47
- Delivery run (manual fire 13:24) created Family events with attendee partner@voorbeeld.nl (placeholder in Worker env PARENTS). Delivery trigger DISABLED by me; I could not interrupt the session (permission). Asked Dan: stop session, PAUSED=delivery, fix PARENTS, clean agenda. Not confirmed yet.
- Triage routine works (repo + connectors + sonnet set by Dan); 2 forwarded class letters skipped (SENDER_ALLOWLIST).
- PRD docs/specs/parents-in-settings-and-holiday-kids.md APPROVED ("ok"): HC-47 holiday for all kids (kid_id null), HC-46 parents in Settings (max 2, active, delivery only to active, sign-in stays env). Build B first. Flow: test-writer -> developer from PRD alone (worktree) -> admit --reference-dir on its tree is not needed if tests admitted before -> reviewer -> Dan's yes to push. Re-enable delivery trigger only after HC-46 live and PARENTS fixed.
