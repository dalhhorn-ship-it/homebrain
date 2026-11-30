# Handoff — 2026-11-30 (night) — HC-34..37, 39 built on branch; HC-38 building

## State
- main = 58465f4 (unchanged). Work branch `claude/inspiring-lovelace-sidoet` (pushed, HEAD c4081a6+). Nothing pushed to main or live. Each push to main and each live schema/data change needs Dan's explicit yes.
- Done and ticked on the branch: HC-34 toets subtitle; HC-35 top tabs/Schema week/Things to do/phone Menu (+ rev 1: no School on a confirmed study day); HC-36 three practice cards; HC-37 wall "Mijn week" + tick + A4 print + Saturday mail 07:00 (+ rev 2: all confirmed tests of the kid in any layer but work; rev 3: stable tile order, built as assumption, asked Dan); HC-39 small UI fixes. All non-settings acceptance tests pass (564); unit tests green.
- HC-38 settings matrix: BUILT and merged, 70/70; all acceptance pass except the 13 superseded HC-23 tests (tests/acceptance/calendar-kind-settings; test-writer's table: 11 covered by HC-38 tests, 2 superseded, nothing to port). Final reviewer said "Review: fix first": (1) my-week.ts new wall kinds birthday/deadline/other must require visibility === "family" (cockpit kid-less items would leak to the wall token when switched on); (2) DEPLOY-CHECKLIST 5b stale line (fixed); nice: channel-matrix.tsx toggle snapshot per click, PUT writes an audit row on a no-op + audit never pruned (TD note). Browser test (uitest5, PORT 8822) running: no src edits until it returns; then developer fixes (1) + nice ones + its findings, re-review for `Review: ship`, tick HC-38.
- Dan 2026-11-30: "1 ja, 2 ja 3 ja 4 allebei" = (1) retire the 24 stale tests (11 stale admitted ids + the HC-23 suite calendar-kind-settings) with `baseline --allow-shrink` and Acceptance-Change trailers; (2) re-admit the 5 hand-renamed ids (kidweek c35/c36/c38, wallboard c4) via the process from pre-change commit 5ba9c7f; (3) wall rev 3 tile order approved; (4) wallboard-both-kids default = Allebei, but explicit approval of that PRD still asked (not built). A test-writer (background) does (1) and (2). NEVER hand-write admitted entries.
- Draft PRD waiting for Dan: docs/specs/wallboard-both-kids.md ("Allebei" view; 2 questions).

## Before asking Dan for "push"
- Final reviewer over the whole range with `Review: ship` trailer (docs/policies/merge-gate.md), full `python3 scripts/gate.py --no-record` green, `acceptance.py baseline`, `bash scripts/check.sh`.
- Live steps needing his yes (docs/DEPLOY-CHECKLIST.md): migrations 0023 (School seed), 0024 (date notes), 0025 (wall ticks), 0026 (settings audit, HC-38), practice top-up (dry run, then apply); tablet reloads once.
- Open with Dan: rev 3 tile order ok?; wallboard-both-kids PRD; earlier items untouched (HC-33 slices 4-8 on branch ccr-f66ed294-lykon3; delivery config REPLACE_WITH_ ids; 'Uitnodigingen FOUT').

## How to work here
- PRD gate: product-manager PRD -> present -> explicit approval -> test-writer -> build. A change to acceptance criteria goes back to Dan as a PRD revision.
- Second reading: build from the PRD alone in a worktree, merge, run the suite (`admit --reference-dir` does not work for vitest). Admit new tests BEFORE the product change exists in the tree, else use a detached worktree at the pre-change commit.
- Agent worktrees start on an old "Initial commit": tell them to `git reset --hard claude/inspiring-lovelace-sidoet` and symlink node_modules. Only one agent at a time may run acceptance.py map/admit (manifest race). Browser testers use `npm run dev` on this checkout: no src edits while one runs; tell agents to use their own PORT and never pkill.
- Keep this note short (always-loaded budget 2500 tokens). Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
