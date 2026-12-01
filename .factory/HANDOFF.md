# Handoff — 2026-12-01 — HC-51 Mijn week layout: approved, building

## Task
Dan: "verbeter mijn weekscherm, verwerk eerst met designer en bouw" (source: uploaded weekly_view_ui_improvements_prompt.md, 5 points: theme toggle, chronological blocks, stacked cards, one header row, task progress). Then "bouw akkoord" on my recommendations.

## State
- Done: PRD docs/specs/mijn-week-layout.md (approved 2026-12-01, Decisions section at end), design docs/design/mijn-week-layout/design.md, BACKLOG HC-51 `[~]`. Commits 19d37ff, 280b9d1 on `claude/gracious-pasteur-y7oplm` (pushed).
- In progress (background agents): test-writer writes tests/acceptance/mijn-week-layout/ in the main tree (no admit, no commit); developer builds HC-51 in a separate worktree from PRD+design only (second reading), commits there, no push.
- Branch: claude/gracious-pasteur-y7oplm; uncommitted: this note.

## Decisions (and why)
- Untimed blocks after all timed, by day part ochtend<middag<avond<none, then title — fixes BSO-above-School bug (byStart in my-week.ts:62-63 sorted missing start first).
- Order applies everywhere (wall, print, weekmail). 3-way segmented theme control reusing src/ui/theme.ts. Print hint in button title + stays on printed page. No wireframe received. HC-45 (+N meer) right after HC-51.

## Next steps
1. When test-writer is done: `python3 scripts/acceptance.py admit mijn-week-layout --reference-dir <developer worktree>` (symlink node_modules there). Ambiguities → back to Dan as PRD questions.
2. Merge/cherry-pick developer commit onto branch; run `python3 scripts/metrics.py test`, acceptance run, `bash scripts/check.sh`.
3. reviewer + ui check (Playwright screenshot at 1024x768), tick HC-51, docs-sync, push branch. Push to main only with Dan's yes.

## Watch out
- Never edit tests/acceptance/** by hand or hand-write admitted entries.
- Wall parity test pins visible text; board.tsx/board.css shared with wall — changes scoped to `.board.app`.
- Earlier open items for Dan still stand (see git history of this file: migration 0027 before deploy, TD-013 token length, GOAL date).
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
