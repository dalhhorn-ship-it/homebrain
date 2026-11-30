# Handoff — 2026-11-30 (night) — tech-debt sweep + HC-40..42 done on branch; waiting for Dan (push, 0027)

## State
- main = origin/main = dfb4540 (HC-34..39 live; migrations 0023-0026 applied live). Work branch `claude/beautiful-babbage-m13cia` pushed. Nothing on main from this session; a push to main needs Dan's yes (squash with `Review: ship`, gate.py first).
- Tech-debt sweep (exemptions in .factory/prd-exemption 2026-11-30): resolved TD-005, 006, 009, 011, 013 (warn only), 014, 015, 016, 017, 018, 020, 023, 027, 028, 031, 036; partly TD-022 (dev route POST /dev/jobs/<name>), TD-035. Reviewer: fix-first (mixed-case TLD bypass, chunked body cap) -> fixed in 357ec33 -> `Review: ship`. Unit 10 s green, acceptance 621/621.
- Also: dashboard ID_RE accepts HC-20a (c220fe9); docs audit fixes (4f0952e).
- HC-40 (check.sh reuses self-test result when no repo file changed; 0.4 s vs ~2.5 min; any change -> full run, TD-051 to split project-health tests), HC-41 (INDEX.md + INDEX-SPECS.md), HC-42 (untick to previous column via migration 0027 cards.prev_column; wall tag colours; a11y n/a cell) built, ticked, `Review: ship` after fixes (d8a28cf). Acceptance 631/631, check green. HC-42 tests admitted 7b77c1f; second reading = HC-42 developer built from PRD without seeing the tests, 631/631 pass in its tree (not recorded via admit --reference-dir).
- Before any push to main: Dan's yes; migration 0027 must be applied live BEFORE that deploy (ticking fails without it). TD-013 waits for Dan to confirm live token >= 32 chars.
- Open for Dan: GOAL 19 Dec vs M1 18 Dec; HC-33 tick (built, reviewed?); LP-1/LP-2 [~] state; wallboard-both-kids Q2 + approval; earlier items (HC-33 slices branch, REPLACE_WITH_ ids, 'Uitnodigingen FOUT').
- Live hygiene after a push: AUTOMATION_TOKEN < 32 chars now logs `automation_token_weak`; GOOGLE_* and ADAPTERS secrets can be deleted from the Worker.

## How to work here
- PRD gate; exemptions are dated and lapse overnight. Never edit tests/acceptance/**; NEVER hand-write admitted entries. Second reading now works with `acceptance.py admit <slug> --reference-dir <full tree with node_modules>` (TD-028).
- Agent worktrees: `git reset --hard claude/beautiful-babbage-m13cia`, symlink node_modules. One agent at a time for acceptance.py map/admit.
- Keep this note short. Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
