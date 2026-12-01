# Handoff — 2026-12-01 — HC-51 Mijn week layout: done on branch

## Task
Dan: "verbeter mijn weekscherm, verwerk eerst met designer en bouw" (source: uploaded weekly_view_ui_improvements_prompt.md, 5 points: theme toggle, chronological blocks, stacked cards, one header row, task progress). Then "bouw akkoord" on my recommendations.

## S## State
- HC-51 done and ticked on claude/gracious-pasteur-y7oplm: feat 5a54f85, fix 9884a5f, tests admitted a5857d4 (5 rejected removed 46014b9). check.sh green (659/659); acceptance 703/703 (HC-47 c12 "(missing)" pre-existing on main).
- Dan OK'd shortening section headings (Goal/Users/UX/Risks/Effort) in 4 specs to fit the INDEX-SPECS budget.
- Not on main. Push to main needs Dan's yes (squash, `Review: ship`, gate.py first); reviewer not yet run on HC-51.

ecisions (and why)
- Untimed blocks after all timed, by day part ochtend<middag<avond<none, then title — fixes BSO-above-School bug (byStart in my-week.ts:62-63 sorted missing start first).
- Order applies everywhere (wall, print, weekmail). 3-way segmented theme control reusing src/ui/theme.ts. Print hint in button title + stays on printed page. No wireframe received. HC-45 (+N meer) right after HC-51.

## Next steps
1. On Dan's yes: reviewer on HC-51, then ship to main (migration 0027 must be live first, see earlier notes).
2. HC-45 (+N meer) next.

## Watch out
- Never edit tests/acceptance/** by hand or hand-write admitted entries.
- Wall parity test pins visible text; board.tsx/board.css shared with wall — changes scoped to `.board.app`.
- Earlier open items for Dan still stand (see git history of this file: migration 0027 before deploy, TD-013 token length, GOAL date).
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
