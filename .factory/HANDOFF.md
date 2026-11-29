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
2. HC-1, HC-2 done. Wave 2 built: slice/hc-3 (04ba17a), slice/hc-4 (13de669) NOT landed: `slices.py land` gate fails on (a) ERR_MODULE_NOT_FOUND in gate sandbox (no node_modules), (b) acceptance.command writes no JUnit at $ACCEPTANCE_JUNIT, (c) review trailer missing. Fix gate wiring (HC-1 bugfix: factory.json / vitest.acceptance.config.ts / see docs/policies/merge-gate.md), then reviewer per slice → amend slice commit with `Review: ship` → land. Cross-slice request from HC-4: src/platform/testing.ts standins.auth must be the same object as standinAuth (src/features/auth/provider.ts). Acceptance tests foundation committed ed010fb (not admitted: needs JUnit + second reading). Log HC-3/HC-4 assumptions in mission Decision log.
3. In parallel: landing page mock artifact agent running (Design type, Parent Cockpit DS, invented names). Landing PRD docs/specs/landing-page.md is DRAFT: Dan must answer: other families (goal change)? Dutch only? Then approve.
4. End: HC-16 audit + checklist, karen + jenny, morning report (python3 scripts/mission_report.py).

## Watch out
- Don't write PRD-exemption/waiver lines yourself. Never push/merge to main.
- check.sh: 1 template self-test fails (TD-001).
