# Handoff — 2026-11-30 (late) — HC-34..39 live; HC-40 approved, tests being written

## State
- origin/main = dfb4540 (HC-34..39 squash, live). Work branch `claude/awesome-brahmagupta-i25nah` (pushed). Each push to main and each live schema/data change needs Dan's explicit yes.
- HC-40 (docs/specs/wallboard-both-kids.md, rev 2) APPROVED by Dan 2026-11-30 ("ok ja op alle drie de vragen akkoord"): Part A tablet "Allebei" (default Allebei); Part B one Meer section "Mijn week" replacing Week van Loui/Edial + Wandscherm, filter Loui|Edial|Allebei, read-only, "<" Vandaag ">", wall link + tick log moved there, one "Afdrukken (A4)" = one A4 landscape page (browser "Opslaan als PDF"); Binnenkort/Schema button/date picker dropped; third kid out of scope. Backlog line HC-40 added (unticked).
- Running (background): test-writer writes/admits tests/acceptance/wallboard-both-kids/ (before any src change) + SUPERSEDED.md table of old tests that navigate via "Week van Loui" / assert old screens. Retiring or re-pointing those needs Dan's yes (Acceptance-Change trailers, `baseline --allow-shrink`; NEVER hand-write admitted entries).
- Running (background): dashboard regenerate + republish to https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D (page ~290 KB, publish via subagent).

## Next
1. Test-writer done -> show Dan SUPERSEDED table, ask yes for retire/re-point.
2. Architect call (wall is a server-rendered page, not Preact: how the app reuses the view without giving the wall token app access, ADR 0016) -> developer builds slice 1 (tablet Allebei, fit check 1024x768/1180x820) and slice 2 (Meer Mijn week + one-page print) -> reviewer `Review: ship` -> browser test -> tick HC-40.
3. Then: practice top-up (dry run, show counts, then apply with Dan's yes); HC-33 review + tick (branch ccr-f66ed294-lykon3); delivery config REPLACE_WITH_ ids; 'Uitnodigingen FOUT'.

## How to work here
- PRD gate: product-manager PRD -> present -> explicit approval -> test-writer -> build. Change to acceptance criteria = PRD revision back to Dan.
- Admit new tests BEFORE the product change exists in the tree, else use a detached worktree at the pre-change commit. Only one agent at a time runs acceptance.py map/admit.
- Agent worktrees start on an old "Initial commit": `git reset --hard <work branch>` and symlink node_modules. Browser testers: own PORT, never pkill, no src edits while one runs.
- Ship to main: squash branch onto origin/main on a local branch, `python3 scripts/gate.py --no-record` PASS, `Review: ship`, `Refs:` and `Acceptance-Change:` trailers; push only after Dan says push; then deploy-watcher in background.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
