# Handoff — 2026-11-29 ~14:00 — mission hc-phase1b ACTIVE: wave A LANDED, next: HC-19 land + acceptance admission, then HC-16 (branch mission/hc-phase1b → push to origin claude/confident-maxwell-mcc7n6)

## Task
Dan (PM, plain words, one recommendation) builds Parent OS in homebrain. Mission hc-phase1b runs autonomously (go: "go, with the school dates"; caps $150, 10 h until 22:37Z, 60 cont., features 5). Never ask Dan; assumptions → PRDs + docs/missions/hc-phase1b.md Decision log; park blocked [!].

## State
- LANDED + pushed (b74d6fe, then e29d670 marks HC-19 [~]): HC-5b (Ter Cleeff holidays + 7 study days), TD-003 (fail-closed env, check before assets, dev path containment; worker tests), HC-12 (work targets, system_key attend match only; TD-008/TD-009 logged), HC-15 (wall: /api/app/wall/link, /api/wall/dates bearer; public/wall.{html,js,css}; sw.js skips /wall; dev server maps /wall), HC-14 (loui-week + /print). BACKLOG ticked. Acceptance baseline 66. check.sh 639/639 ok. Gates take ~2.5 min each (check.sh self-tests) — be patient, don't assume a hang.
- slices.py land --slice values: HC-5b→HC-5, TD-003→HC-1, HC-12→HC-11, HC-19 → probably needs a cross-cutting value (check slices.py check output).
- 78c37c5 retired superseded never-admitted tests (old hc-phase1-loui, work-calendar).
- In flight: HC-19 developer (slice/hc-19, worktree .claude/worktrees/agent-a0bbd03f6dfd751d3, sha 158101b; rebasing + adding src/rebrand.test.ts). Breaks ONE admitted test: hc-phase1-digest c1 (subject "Home Copilot: week van") → test-writer must supersede it (approved by hc-phase1b-rebrand c2). Then review + land.
- In flight: test-writer admitting hc-phase1b-{school-dates,invites,loui,release} on slice/acceptance-1b (worktree .claude/worktrees/agent-af27f5caccac749c1); rebrand tests parked aside until HC-19 lands. Will return the land command.
- Dan's notes: Cloudflare account exists; Claude is connected to assistant Gmail + Calendar (logged; app still needs Google OAuth client per ADR 0003 T14).
- Dashboard artifact: https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D (stale; republish at end: `python3 scripts/dashboard.py`, read live version, publish dashboard/index.html to same url).

## Next steps
1. Land acceptance-1b; review + land HC-19; admit rebrand tests + supersede digest c1; baseline; tick HC-19; push.
2. HC-16: mark [~]; security-audit-run skill (static), fix high/medium, lows → TECH-DEBT; write docs/DEPLOY-CHECKLIST.md incl. rollback (per docs/specs/hc-phase1b-release.md); tick.
3. karen + jenny; `python3 scripts/mission_report.py hc-phase1b`; republish dashboard; plain summary for Dan (shipped, parked, go-live: Google OAuth client; confirm Gmail connector on scheduled triage task; verify 2027-28 holidays; connect Cloudflare Git integration at first deploy).

## Watch out
- Don't write PRD-exemption/waiver lines yourself. Never push/merge to main.
- Code edits need a [~] backlog item linked to an hc-phase1b-* PRD (write guard).
- Waiting: use foreground `timeout 570 bash -c 'until …; do sleep 15; done'` instead of ending turns (each stop costs a continuation).
