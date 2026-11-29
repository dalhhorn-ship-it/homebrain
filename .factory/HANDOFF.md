# Handoff — 2026-11-29 ~15:00 — mission hc-phase1b COMPLETE (all items closed; HC-20 parked), retro done (branch mission/hc-phase1b → origin claude/confident-maxwell-mcc7n6)

## Task
Dan (PM, plain words, one recommendation) builds Parent OS in homebrain. Mission hc-phase1b runs autonomously (go: "go, with the school dates"; caps $150, 10 h until 22:37Z, 60 cont., features 5). Never ask Dan; assumptions → PRDs + docs/missions/hc-phase1b.md Decision log; park blocked [!].

## State
- All landed + pushed: HC-5b, TD-003, HC-12, HC-14, HC-15, HC-19, HC-16; acceptance baseline 99; check.sh 639/639 ok. HC-20 (real Google / connectors) parked [!]. Worktrees under .claude/worktrees/ and /home/user/wt-hc-5b can be removed.
- Dan's notes: Cloudflare account exists; Claude is connected to assistant Gmail + Calendar (logged; app still needs Google OAuth client per ADR 0003 T14).
- Dashboard artifact: https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D (stale; republish at end: `python3 scripts/dashboard.py`, read live version, publish dashboard/index.html to same url).

## Next steps
0. PR #1 → main: CI gate PASSES (after c048efc YAML fix + HC-21 gate trailer fix, 91e427d); only the template-only 'New-project smoke' CI step fails (bootstrap.sh deletes its test). Removing that step was blocked by the permission classifier; asked Dan: merge / remove the smoke step / wait. Comment posted on PR #1. danfactory session_01JD4gekYsv8mQNgihA15aHh has PR danfactory#2 with learnings PRD (needs Dan's approve there), told about YAML bug, HC-21 and the smoke step.
1. Mission hc-phase1b complete: report docs/missions/hc-phase1b-report.md (section "For Dan: before go-live"). Retro done (LEARNINGS + docs/policies/mission.md "Learned").
2. Next brief to propose to Dan: HC-20 connector-based delivery (Claude run uses Calendar/Gmail/Drive connectors; parent sign-in via Cloudflare Access) — PRD + ADR, then a new mission go typed by Dan in that session.
3. Republish dashboard to https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D (read live version first; dashboard/index.html is regenerated).
4. Open debt worth doing soon: TD-022 (dev server jobs/PAUSED), TD-021 (untested criteria), TD-008 (attend card producer).

## Watch out
- Don't write PRD-exemption/waiver lines yourself. Never push/merge to main.
- Code edits need a [~] backlog item linked to an hc-phase1b-* PRD (write guard).
- Waiting: use foreground `timeout 570 bash -c 'until …; do sleep 15; done'` instead of ending turns (each stop costs a continuation).
