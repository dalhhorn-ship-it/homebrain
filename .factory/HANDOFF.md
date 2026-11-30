# Handoff — 2026-11-30 (night) — tech-debt sweep done; PRD fast-check APPROVED, HC-40..42 building

## State
- main = origin/main = dfb4540 (HC-34..39 live; migrations 0023-0026 applied live). Work branch `claude/beautiful-babbage-m13cia` pushed. Nothing on main from this session; a push to main needs Dan's yes (squash with `Review: ship`, gate.py first).
- Tech-debt sweep (exemptions in .factory/prd-exemption 2026-11-30): resolved TD-005, 006, 009, 011, 013 (warn only), 014, 015, 016, 017, 018, 020, 023, 027, 028, 031, 036; partly TD-022 (dev route POST /dev/jobs/<name>), TD-035. Reviewer: fix-first (mixed-case TLD bypass, chunked body cap) -> fixed in 357ec33 -> `Review: ship`. Unit 10 s green, acceptance 621/621.
- Also: dashboard ID_RE accepts HC-20a (c220fe9); docs audit fixes (4f0952e).
- PRD docs/specs/fast-check-and-debt-decisions.md APPROVED by Dan ("A en b ok", recommended answers). HC-41 index split merged (b315c04). HC-40 check.sh reuse: developer in worktree. HC-42 (untick to previous column, needs migration 0027 -> live apply needs Dan's yes; wall tag colours; a11y n/a cell): test-writer admitting tests (criteria 9-12), then second reading with `admit --reference-dir`, then developer. TD-013 waits for Dan to confirm live token >= 32 chars. Tick HC-40..42 only after check.sh + reviewer.
- Open for Dan: GOAL 19 Dec vs M1 18 Dec; HC-33 tick (built, reviewed?); LP-1/LP-2 [~] state; wallboard-both-kids Q2 + approval; earlier items (HC-33 slices branch, REPLACE_WITH_ ids, 'Uitnodigingen FOUT').
- Live hygiene after a push: AUTOMATION_TOKEN < 32 chars now logs `automation_token_weak`; GOOGLE_* and ADAPTERS secrets can be deleted from the Worker.

## How to work here
- PRD gate; exemptions are dated and lapse overnight. Never edit tests/acceptance/**; NEVER hand-write admitted entries. Second reading now works with `acceptance.py admit <slug> --reference-dir <full tree with node_modules>` (TD-028).
- Agent worktrees: `git reset --hard claude/beautiful-babbage-m13cia`, symlink node_modules. One agent at a time for acceptance.py map/admit.
- Keep this note short. Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
