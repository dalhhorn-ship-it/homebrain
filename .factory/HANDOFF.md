# Handoff — 2026-12-01 — HC-51 Kanban column in "Wat gaat waarheen"

## Task
Dan: "laat ook hier kiezen wat wel en niet naar kanban taken gaat; toetsoefenen is overwhelming in kanban, toetsdeadlines niet." Add a Kanban column to the channel matrix.

## State
- HC-51 DONE on branch `claude/epic-cray-oht02y` (86645da, pushed): build 0c86a39, tests admitted 7fdf38a (second reading = blind build), baseline 6dbfb65, review `Review: ship` + fixes 86645da. Unit green, check ok, acceptance 721/721. HC-51 ticked.
- SHIPPED: Dan said "ok push to main"; main = a2268ee (squash, merged HC-52 first), Cloudflare build live in 152s.
- TD-057: stale admitted HC-47 id reported "missing" (unrelated).

## Decisions (and why)
- Kanban column only for Taken, Oefenen, Meenemen (only these create cards; date kinds never do). Defaults on. Storage: calendar_settings calendar='kanban', no migration.
- Off stops mail triage + practice top-up only; + Plan, manual cards, rollover reminder, Drive-drop task always work. Existing cards untouched, no backfill.
- Test-writer questions (routes, skip-count wording) resolved as technical defaults in the PRD, not product questions.

## Next steps
1. Nothing open for HC-51. Next: Dan's older open items below; TD-057.

## Watch out
- Never edit tests/acceptance/** yourself; only test-writer, with `Acceptance-Change: settings-kanban-channel`.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
- Older open items for Dan (from previous note): migration 0027 live before next deploy; GOAL 19 vs 18 Dec; HC-33 tick; TD-013 token length.
