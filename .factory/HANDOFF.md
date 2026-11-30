# Handoff — 2026-11-30 — HC-28 building; HC-29 draft; delivery test

## State
- main = 798da0d: D1 null-bind fix (nullSafeDb) + scheduler throttle (Job.minIntervalHours, jobDue; holiday-import 24h) + index trim. Pushed at Dan's "push to main". Fixes + Plan save and holiday import live.
- Work branch claude/dazzling-pasteur-5i1cby: main merged in; HC-28 slice 1 (Schema: src/features/schedule, migration 0019, ADR 0014) and slice 3 (mail links rfc822msgid, migration 0020 source_links.rfc_id, kanban default Alles, Toetsen per kid) merged; tests green. Locked tests updated (74f8c49: hc-phase1b-loui c3; c28 route GET /api/app/loui-week?kid=).
- Slice 2 (week per kid, Binnenkort, school line, tints, occurrences in Kalender/Overzicht) building in a worktree developer (background).
- HC-29 Quick-Plan modal PRD DRAFT docs/specs/quick-plan-modal.md: needs Dan's ok; 3 open questions (drop "Bewaar als concept" button keep tab; "half 3"=14:30 for 1-6; parse per keystroke).
- Live data adds: first mail batch, Edial voetbal card, test mail (Loui topografie 7 Dec, Engels 16 Dec).

## Open
- Dan asked: test a calendar invite + weekly digest email to dalhhorn@gmail.com (approved address). Running via an agent.
- ipad-kanban-layout c4 and agenda c11 fail now: suspected real-date time bomb; slice-2 dev reports cause.
- Before HC-28 to main: migrations 0019, 0020 must be applied live first (ask Dan's yes), gate PASS, review.
- Dan: Cloudflare Access session duration → 1 month (told).

## Watch out
- PRD gate: HC-29 no code before Dan's ok. Each push to main needs Dan's explicit ok. Live schema changes need Dan's explicit yes.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
