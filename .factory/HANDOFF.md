# Handoff — 2026-12-01 — sweep + HC-41..43 pushed to main (1e854e5); deploy watched

## State
- main = 1e854e5 (squash of this branch, `Review: ship`, gate PASS). Before it: 62e80cc (other session: HC-40 wall "Allebei" + Meer "Mijn week"). Migration 0027 (cards.prev_column) applied live 2026-12-01 and recorded in d1_migrations (id 21). Work branch `claude/beautiful-babbage-m13cia` merged with main.
- This branch's items were renumbered after the HC-40 collision: HC-41 check.sh reuse, HC-42 docs index split, HC-43 untick to previous column + wall tag colours + a11y; TD-052 (split project-health self-tests so app commits also get a fast check), TD-053 (untick of an already-open card).
- deploy-watcher launched for 1e854e5; check its result.
- Waiting for Dan: TD-013 (is live AUTOMATION_TOKEN >= 32 chars? then enforce); GOAL 19 Dec vs M1 18 Dec; HC-33 tick; LP-1/LP-2 state; delete unused Worker secrets GOOGLE_* and ADAPTERS.
- Status overview for Dan given 2026-11-30: reviews work and catch real bugs (3 of 3 rounds today found must-fixes); second reading was broken until TD-028; retro never run; issue ledger/runner unused; main agent ~half of tokens.

## How to work here
- PRD gate; exemptions are dated and lapse overnight. Never edit tests/acceptance/** yourself (test-writer); NEVER hand-write admitted entries. Second reading: `acceptance.py admit <slug> --reference-dir <full tree>`.
- Other sessions push to main too: fetch before numbering backlog/TD ids and before building a squash.
- Agent worktrees: `git reset --hard claude/beautiful-babbage-m13cia`, symlink node_modules. One agent at a time for acceptance.py map/admit.
- Keep this note short. Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
