# Handoff — 2026-12-01 — HC-51 Mijn week layout: approved, building

## Task
Dan: "verbeter mijn weekscherm, verwerk eerst met designer en bouw" (source: uploaded weekly_view_ui_improvements_prompt.md, 5 points: theme toggle, chronological blocks, stacked cards, one header row, task progress). Then "bouw akkoord" on my recommendations.

## State
- Built + pushed: 5a54f85 feat, 9884a5f fix (fit 1024x768, title wrap; browser-verified, screenshots in docs/design/mijn-week-layout/). 14 HC-51 tests admitted (a5857d4). metrics test green.
- Open for done: check.sh red on (a) INDEX-SPECS.md 2035 tokens (<2000 needed; doc-keeper checking archive convention, no budget change), (b) gate test-not-admitted for 5 rejected HC-51 ui.test cases (test-writer removing them per policy). 48ac3af (doc-keeper) not yet pushed when written.
- After green: tick HC-51 [x] in BACKLOG, reviewer, push, report to Dan. HC-47 c12 "(missing)" is pre-existing on main.
- Branch: claude/gracious-pasteur-y7oplm.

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
