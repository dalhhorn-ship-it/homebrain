# Handoff — 2026-11-30 (late) — HC-40 live

## State
- origin/main = a3a1979 = HC-40 squash (Review: ship, gate PASS), pushed at Dan's "push" 2026-11-30; Cloudflare Workers Builds homebrain + copilothome and CI gate all success. No migrations. Live URL not in repo and wrangler not logged in here, so no /version smoke check: Dan checks himself (tablet reload once, sw cache v2). Browser test skipped at Dan's word.
- Work branch `claude/awesome-brahmagupta-i25nah` = main content + metrics commits.
- HC-40 nice-to-haves not done: "+N" cue instead of silent scroll in public/board.css (>7 blocks/cell, task panel at 1024x768); setSeen in render -> useEffect (src/features/my-week/ui/section.tsx). TD-051 notes developer deviations.

## Next
1. Dan's feedback on HC-40 live.
2. Practice top-up (dry run, show Dan counts, apply on yes).
3. HC-33 review + tick (branch ccr-f66ed294-lykon3); delivery config REPLACE_WITH_ ids; 'Uitnodigingen FOUT'.

## How to work here
- PRD gate: product-manager PRD -> present -> explicit approval -> test-writer -> build. Change to acceptance criteria = PRD revision back to Dan.
- Admit new tests BEFORE the product change exists in the tree, else use a detached worktree at the pre-change commit. Only one agent at a time runs acceptance.py map/admit.
- Agent worktrees start on an old "Initial commit": `git reset --hard <work branch>` and symlink node_modules. Browser testers: own PORT, never pkill, no src edits while one runs.
- Ship to main: squash branch onto origin/main on a local branch, `python3 scripts/gate.py --no-record` PASS, `Review: ship`, `Refs:` and `Acceptance-Change:` trailers; push only after Dan says push; then deploy-watcher in background.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
