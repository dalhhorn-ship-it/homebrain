# Handoff — 2026-11-29 ~15:00 — mission hc-phase1b COMPLETE (all items closed; HC-20 parked), retro done (branch mission/hc-phase1b → origin claude/confident-maxwell-mcc7n6)

## Task
Dan (PM, plain words, one recommendation) builds Parent OS in homebrain. Mission hc-phase1b runs autonomously (go: "go, with the school dates"; caps $150, 10 h until 22:37Z, 60 cont., features 5). Never ask Dan; assumptions → PRDs + docs/missions/hc-phase1b.md Decision log; park blocked [!].

## State
- All landed + pushed: HC-5b, TD-003, HC-12, HC-14, HC-15, HC-19, HC-16; acceptance baseline 99; check.sh 639/639 ok. HC-20 (real Google / connectors) parked [!]. Worktrees under .claude/worktrees/ and /home/user/wt-hc-5b can be removed.
- Dan's notes: Cloudflare account exists; Claude is connected to assistant Gmail + Calendar (logged; app still needs Google OAuth client per ADR 0003 T14).
- Dashboard artifact: https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D (stale; republish at end: `python3 scripts/dashboard.py`, read live version, publish dashboard/index.html to same url).

## Next steps
0. PR #1 MERGED into main (merge 6095bd8, 2026-11-29) after CI green (YAML fix c048efc, HC-21 gate trailer fix, smoke step removed c18da07 with Dan's ok). Commits after this need a new PR. danfactory PR #2 (learnings PRD, parts G/H/I urgent) awaits Dan's approve in session_01JD4gekYsv8mQNgihA15aHh.
1. Mission hc-phase1b complete: report docs/missions/hc-phase1b-report.md (section "For Dan: before go-live"). Retro done (LEARNINGS + docs/policies/mission.md "Learned").
2. HC-20: PRD docs/specs/hc20-connector-delivery.md APPROVED by Dan (answers recorded: one daily run, sender = assistant account, Drive folder confirmed); ADR 0007 written with slices HC-20a..f (rows in ADR 0004). Mission brief 'hc20' posted ($100, 8 h, 50 cont., features 1; picks: keep link-scrubbed summaries in digest, Drive-sourced dates go to review queue, no extra Sunday run — Dan said one run a day, wall gets its own Access bypass). WAITING for Dan's go typed in chat; then `python3 scripts/mission.py start hc20 --go "<his words>" ...` on a new branch from this tip.
3. Republish dashboard to https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D (read live version first; dashboard/index.html is regenerated).
4. Open debt worth doing soon: TD-022 (dev server jobs/PAUSED), TD-021 (untested criteria), TD-008 (attend card producer).

## Watch out
- Don't write PRD-exemption/waiver lines yourself. Never push/merge to main.
- Code edits need a [~] backlog item linked to an hc-phase1b-* PRD (write guard).
- Waiting: use foreground `timeout 570 bash -c 'until …; do sleep 15; done'` instead of ending turns (each stop costs a continuation).
