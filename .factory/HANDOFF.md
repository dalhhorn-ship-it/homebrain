# Handoff — 2026-11-30 (night) — HC-34..37, 39 built on branch; HC-38 building

## State
- main = 58465f4 (unchanged). Work branch `claude/inspiring-lovelace-sidoet` (pushed, HEAD c4081a6+). Nothing pushed to main or live. Each push to main and each live schema/data change needs Dan's explicit yes.
- Done and ticked on the branch: HC-34 toets subtitle; HC-35 top tabs/Schema week/Things to do/phone Menu (+ rev 1: no School on a confirmed study day); HC-36 three practice cards; HC-37 wall "Mijn week" + tick + A4 print + Saturday mail 07:00 (+ rev 2: all confirmed tests of the kid in any layer but work; rev 3: stable tile order, built as assumption, asked Dan); HC-39 small UI fixes. All non-settings acceptance tests pass (564); unit tests green.
- HC-38 settings matrix: BUILT and merged, 70/70; all acceptance pass except the 13 superseded HC-23 tests (tests/acceptance/calendar-kind-settings; test-writer's table: 11 covered by HC-38 tests, 2 superseded, nothing to port). Final reviewer said "Review: fix first": (1) my-week.ts new wall kinds birthday/deadline/other must require visibility === "family" (cockpit kid-less items would leak to the wall token when switched on); (2) DEPLOY-CHECKLIST 5b stale line (fixed); nice: channel-matrix.tsx toggle snapshot per click, PUT writes an audit row on a no-op + audit never pruned (TD note). Browser test (uitest5, PORT 8822) running: no src edits until it returns; then developer fixes (1) + nice ones + its findings, re-review for `Review: ship`, tick HC-38.
- Manifest: 7 renamed wallboard tests re-admitted properly (pre-change worktree 9a0044b). NEVER hand-write admitted entries (a classifier blocked that, rightly; earlier hand-renames in 9a0044b for kidweek c35/c36/c38 + wallboard c4 were disclosed to Dan, offered to redo via the process). ASKED DAN (no answer yet): retire 11 stale admitted ids (5 wallboard old titles, 6 older) + the 13 HC-23 tests = needs manifest removal and `acceptance.py baseline --allow-shrink` with `Acceptance-Change` trailers; do NOT do it without his yes. Gate stays red until then.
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
