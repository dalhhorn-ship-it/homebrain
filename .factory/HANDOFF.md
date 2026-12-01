# Handoff — 2026-12-01 — HC-51 Kanban column in "Wat gaat waarheen"

## Task
Dan: "laat ook hier kiezen wat wel en niet naar kanban taken gaat; toetsoefenen is overwhelming in kanban, toetsdeadlines niet." Add a Kanban column to the channel matrix.

## State
- Branch `claude/epic-cray-oht02y` (pushed up to bb11394). Nothing on main.
- PRD docs/specs/settings-kanban-channel.md approved by Dan in chat ("akkoord") 2026-12-01; HC-51 `[~]` in docs/BACKLOG.md.
- Acceptance tests written by test-writer: a2871fe (tests/acceptance/settings-kanban-channel/, 12 ACs, 32 tests, all failing as expected). NOT admitted yet.
- In progress: test-writer updating sibling suite settings-channel-toggles for a 4th channel + adding "Technical contract" section to the PRD.

## Decisions (and why)
- Kanban column only for Taken, Oefenen, Meenemen (only these create cards; date kinds never do). Defaults on. Storage: calendar_settings calendar='kanban', no migration.
- Off stops mail triage + practice top-up only; + Plan, manual cards, rollover reminder, Drive-drop task always work. Existing cards untouched, no backfill.
- Test-writer questions (routes, skip-count wording) resolved as technical defaults in the PRD, not product questions.

## Next steps
1. After sibling-suite update: second reading (fresh agent builds from PRD alone in a worktree with node_modules), then `python3 scripts/acceptance.py admit settings-kanban-channel --reference-dir <dir>` (also re-admit changed sibling ids).
2. `developer` builds HC-51 (channel-matrix.tsx, settings/server.ts restore deletes 'kanban', triage.ts:249-299, top-up).
3. `python3 scripts/metrics.py test`, reviewer, `bash scripts/check.sh`, docs-sync (ADR 0017 addendum), tick HC-51.
4. Push to main only with Dan's yes.

## Watch out
- Never edit tests/acceptance/** yourself; only test-writer, with `Acceptance-Change: settings-kanban-channel`.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
- Older open items for Dan (from previous note): migration 0027 live before next deploy; GOAL 19 vs 18 Dec; HC-33 tick; TD-013 token length.
