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
1. Mission hc-phase1 ACTIVE (go "go start", caps $50/20h/100). Branch mission/hc-phase1, pushed to origin claude/confident-maxwell-mcc7n6 (session push rule; never main). 8 PRDs approved by mission (docs/specs/hc-phase1-*.md), linked from M1. ADR 0003 threat model + 0004 architecture (Workers+Hono+D1, Preact PWA, Vitest on node:sqlite stand-in; slice table 6 waves; commands in 0004 §Commands).
2. Wave 1+2 DONE (HC-1..4 landed, foundation baseline 10). Wave 3 BUILT, not landed: slice/hc-5 469df37 (holidays; data/holidays/holidays.json verified:false — rijksoverheid.nl blocked, dates from memory: Dan must verify), slice/hc-6 b38dd24 (triage), slice/hc-9 b34f312 (app shell; views API /api/app/views/*). Acceptance tests for holidays/triage/app committed 2d35e38 (17 tests, not admitted). NEXT: reviewers ×3 → amend `Review: ship` in each worktree (.claude/worktrees/agent-*) → test-writer admits the 3 suites against a merged temp worktree (temporary reference_command) → land HC-5, HC-6, HC-9 → `acceptance.py baseline` → tick. Cross-slice request (apply as coordinator, HC-1 path): package.json `dev` script runs `node tools/build.mjs` first. Helper: scratchpad/wait.sh N.. waits for slice commits.
3. In parallel: landing page mock artifact agent running (Design type, Parent Cockpit DS, invented names). Landing PRD docs/specs/landing-page.md is DRAFT: Dan must answer: other families (goal change)? Dutch only? Then approve.
4. End: HC-16 audit + checklist, karen + jenny, morning report (python3 scripts/mission_report.py).

## Watch out
- Don't write PRD-exemption/waiver lines yourself. Never push/merge to main.
- check.sh: 1 template self-test fails (TD-001).
