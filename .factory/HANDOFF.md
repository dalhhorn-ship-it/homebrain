# Handoff — 2026-11-29 — operating model chosen, next: mission brief (branch claude/confident-maxwell-mcc7n6)

## Task
Dan (PM, plain words, one recommendation) builds Home Copilot in homebrain. Dan: "full rebuild - only use this repo as inspiration and then we move to autonomous build as soon as the specs are set up for success". Inspiration: docs/reference/copilothome/.

## State
- docs/GOAL.md agreed (responsive web app on phone/tablet/laptop, invites to both personal Gmail calendars + Dan's work, Toetsen tab, Loui printable week + wall mode, region north).
- docs/OPERATING-MODEL.md + ADR 0002 agreed ("ok"): software-product + automation-script, L3, autonomy on, gate review required, Cloudflare Workers + D1 default. phase = build.
- BACKLOG M1 HC-1..16 sequenced and sized (42 human-days, target 2026-12-18, tight); M2 HC-17 push, HC-18 partner work calendar. No PRDs yet.
- First data: Gmail msg 1a226adff85ed405 (~40 forwarded .eml, mostly BSO). Real child data: never commit.
- Open: Cloudflare account: Dan says it is set up (2026-11-29); connect Git integration at first deploy; wall-mode tablet/location; design-system wording.

## Next steps
1. Mission hc-phase1 STOPPED at budget cap (report docs/missions/hc-phase1-report.md). Landed + reviewed: HC-1..HC-11, HC-8b, HC-13 (acceptance baseline 66). Product renamed to Parent OS (parent-os) in docs.
2. Dan approved part 2 with go word "start" (2026-11-29). Start it in the fresh session: `python3 scripts/mission.py start hc-phase1b --go "start" --title "Parent OS Phase 1 part 2" --milestone M1 --features 3 --usd 150 --hours 10 --continuations 60 --scope-in "HC-12 work calendar, HC-14 Loui's printable week, HC-15 wall mode, HC-16 security audit + deploy checklist (TD-003 first), HC-19 rebrand product text to Parent OS (new PRD hc-phase1b-rebrand by product-manager, approved by mission), acceptance tests for these, reviewer/audit fixes, karen + jenny, morning report" --scope-out "push/merge to main or production deploy; sending real invites or email; changing Gmail or Google calendars; committing real emails or child data; push notifications and partner work calendar (M2); creating accounts or cloud resources; the landing page (draft PRD awaits Dan)" --brief "<copy of this item>"`, commit, work on branch mission/hc-phase1b, push it to origin claude/confident-maxwell-mcc7n6 (`git push origin mission/hc-phase1b:claude/confident-maxwell-mcc7n6`). PRDs in scope: docs/specs/hc-phase1-invites.md (HC-12), hc-phase1-loui.md (HC-14, HC-15), and the new hc-phase1b-rebrand.md (name it exactly so; Status: approved · date · by mission hc-phase1b).
3. Settled designs: HC-12 work-invites targets via src/features/invites/domain/targets.ts (workFreeTarget per study day/holiday period, workBusyTarget for attended events in office hours, only when the "Wie gaat er?" card (system_key attend|<dateId>) is owned by Dan; no migration). HC-14 routes GET /api/app/loui-week (+ /print A4 HTML), Meer section, week picker. HC-15 /api/app/wall/link (create/revoke), GET /api/wall/dates with hashed bearer token from /wall#t=, needs public/wall.html shell (cross-slice), wake lock, 5-min refresh.
4. Loop that worked: mark [~] → developers in worktrees (reset to mission tip; `bash tools/with-deps.sh true`; own slice paths from ADR 0004) + one test-writer → reviewers → fixes → amend `Review: ship` → test-writer admits vs merged temp worktree (temporary reference_command) → regenerate docs index → `slices.py land` → `acceptance.py baseline` → tick → push. `slices.py land` shows only the last 8 gate lines: reproduce in a temp worktree if unclear.
5. Landing page mock (Parent OS): https://claude.ai/artifact/Ac9UGE1nFM1cwxNtA7fCxc; draft PRD docs/specs/landing-page.md awaits Dan.

## Watch out
- Don't write PRD-exemption/waiver lines yourself. Never push/merge to main.
- check.sh: 1 template self-test fails (TD-001).
