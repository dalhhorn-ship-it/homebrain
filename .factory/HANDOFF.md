# Handoff — 2026-11-29 — operating model chosen, next: mission brief (branch claude/confident-maxwell-mcc7n6)

## Task
Dan (PM, plain words, one recommendation) builds Home Copilot in homebrain. Dan: "full rebuild - only use this repo as inspiration and then we move to autonomous build as soon as the specs are set up for success". Inspiration: docs/reference/copilothome/.

## State
- docs/GOAL.md agreed (responsive web app on phone/tablet/laptop, invites to both personal Gmail calendars + Dan's work, Toetsen tab, Loui printable week + wall mode, region north).
- docs/OPERATING-MODEL.md + ADR 0002 agreed ("ok"): software-product + automation-script, L3, autonomy on, gate review required, Cloudflare Workers + D1 default. phase = build.
- BACKLOG M1 HC-1..16 sequenced and sized (42 human-days, target 2026-12-18, tight); M2 HC-17 push, HC-18 partner work calendar. No PRDs yet.
- First data: Gmail msg 1a226adff85ed405 (~40 forwarded .eml, mostly BSO). Real child data: never commit.
- Open: Cloudflare account (ask at first deploy); wall-mode tablet/location; design-system wording.

## Next steps
1. Mission hc-phase1 STOPPED at budget cap ($59.25 est. / $50) at 12:24 UTC; report docs/missions/hc-phase1-report.md. Landed + reviewed on mission/hc-phase1 (pushed to origin claude/confident-maxwell-mcc7n6): HC-1..HC-11, HC-8b, HC-13; acceptance baseline 66. Not done: HC-12 (work calendar), HC-14 (Loui's week), HC-15 (wall mode), HC-16 (audit + checklist; TD-003 first). Developer designs for 12/14/15 are in the mission report chat; HC-15 worktree has partial uncommitted domain files.
2. Wait for Dan: a NEW mission brief (new go) for HC-12, HC-14, HC-15, HC-16 + karen/jenny, ideally in a fresh session to keep cost down; or promote/merge decisions. Never raise caps; never push to main.
3. Landing page: mock artifact https://claude.ai/artifact/Ac9UGE1nFM1cwxNtA7fCxc; PRD docs/specs/landing-page.md DRAFT (Dan: other families? Dutch only?).
4. Loop that worked: developers in worktrees (reset to mission tip, `bash tools/with-deps.sh true`, own slice paths) → reviewer → fixes → amend `Review: ship` → test-writer admits vs merged temp worktree (temporary reference_command) → regenerate docs index → `slices.py land` → `acceptance.py baseline` → tick.

## Watch out
- Don't write PRD-exemption/waiver lines yourself. Never push/merge to main.
- check.sh: 1 template self-test fails (TD-001).
