# Handoff — 2026-11-30 (late) — tech-debt sweep, test speed, docs review, factory status for Dan

## State
- main = origin/main = dfb4540 (HC-34..39 squash, live; migrations 0023-0026 applied live). Work branch `claude/beautiful-babbage-m13cia` (7aa7669: exemption claims for the sweep). Nothing to push to main without Dan's yes.
- Dan asked (autonomous): resolve most tech debt; check test approach + speed; update/review docs; status overview (multi-agent use, independent reviews, cheap agents, handoffs) in Dutch.
- Running: 3 `developer` agents in worktrees (security TD-011/013/014/015/016/027/031; domain TD-005/006/009/017/018/035/036; tooling TD-020/022/023/028). Merge their commits into the work branch (TECH-DEBT.md conflicts expected), then `reviewer` on the merged diff, then doc-keeper.
- Measured: unit+coverage 20s, acceptance 12s (621 tests), check.sh 228s (645 template self-tests, 4 CPUs, measured while 3 agents ran). Slowest part = template self-tests (TD-019). Speed-up of check.sh is a tooling behaviour change -> needs a PRD (cache by hash of template files).
- Findings for Dan: 525/621 acceptance tests admitted without recorded second reading since hc-connectors (TD-028 made --reference-dir a no-op); no retro run since start; issues/ ledger + runner unused; deploy-watcher records 0 deploys; 79% of tokens unattributed.
- Docs audit (bulk-reader) to fix after merge: DEPLOY-CHECKLIST 0023-0026 boxes; BACKLOG HC-33 [ ] though built+reviewed (verify), LP-1/LP-2 [~] unclear, HC-4 [x] vs Google stub; OPERATING-MODEL:49 preview URL; GOAL 19 Dec vs M1 18 Dec; orphans ADR 0013/0014 + design-system READMEs; scripts/obs/sources.py ID_RE misses suffixed ids (HC-20a); 4 specs over 3k tokens.

## How to work here
- PRD gate; exemptions in .factory/prd-exemption (dated, lapse overnight). Locked tests: never edit tests/acceptance/**; NEVER hand-write admitted entries.
- Agent worktrees: `git reset --hard claude/beautiful-babbage-m13cia`, symlink node_modules. One agent at a time for acceptance.py map/admit.
- Keep this note short. Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
