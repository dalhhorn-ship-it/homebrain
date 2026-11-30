# Handoff — 2026-11-30 (late) — HC-34..39 live; HC-40 approved, tests being written

## State
- origin/main = dfb4540 (HC-34..39 live). Work branch `claude/awesome-brahmagupta-i25nah` (pushed). Push to main / live data changes need Dan's explicit yes.
- HC-40 (docs/specs/wallboard-both-kids.md rev 2, ADR 0018) APPROVED and BUILT: 052b971 slice 1 tablet Allebei, caca930 slice 2 Meer "Mijn week" + one-page A4 print; tests 901db3a (c2/c10 test defects fixed with Dan's yes). 645 unit + 644/644 acceptance green. Second reading skipped at Dan's word.
- Reviewer: no boundary/injection findings; only must-fix = tick HC-40 in BACKLOG. Queued small fixes (after browser test, no src edits while it runs): print .sheet height 190mm -> 188mm (src/features/my-week/domain/print.ts STYLE, blank-2nd-page risk); "+N" cue instead of silent scroll for >7 blocks/cell and task panel at 1024x768 (public/board.css:27,47); setSeen in render -> useEffect (my-week/ui/section.tsx); drop `.sort(() => 0)` (wall/wall-dom.ts:21). Then re-review for `Review: ship`.
- Running: ui-comprehensive-tester (PORT 8850) real-browser test + real-week screenshots for Dan -> docs/reviews/screenshots/hc-40/real-week-*.png.

## Next
1. Browser test back -> fix its findings + queued fixes (developer) -> reviewer `Review: ship` -> tick HC-40 -> show Dan screenshots -> ask "push".
2. Ship: squash onto origin/main on local branch, gate.py --no-record PASS, trailers (Review: ship, Refs: HC-40, Acceptance-Change per touched suite: wallboard-both-kids, mobile-ux-act-paths, wallboard-my-week, top-tabs-schema-nieuws-things), push only after Dan says push; deploy-watcher background; tablet reloads once (sw cache v2).
3. Then: practice top-up (dry run, show counts); HC-33 review + tick; delivery config REPLACE_WITH_ ids; 'Uitnodigingen FOUT'.

## How to work here
- PRD gate: product-manager PRD -> present -> explicit approval -> test-writer -> build. Change to acceptance criteria = PRD revision back to Dan.
- Admit new tests BEFORE the product change exists in the tree, else use a detached worktree at the pre-change commit. Only one agent at a time runs acceptance.py map/admit.
- Agent worktrees start on an old "Initial commit": `git reset --hard <work branch>` and symlink node_modules. Browser testers: own PORT, never pkill, no src edits while one runs.
- Ship to main: squash branch onto origin/main on a local branch, `python3 scripts/gate.py --no-record` PASS, `Review: ship`, `Refs:` and `Acceptance-Change:` trailers; push only after Dan says push; then deploy-watcher in background.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
