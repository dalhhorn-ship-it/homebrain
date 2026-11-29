# Handoff — 2026-11-29 ~13:00 — mission hc-phase1b ACTIVE, wave A built + mostly reviewed, next: fixes → land (branch mission/hc-phase1b → push to origin claude/confident-maxwell-mcc7n6)

## Task
Dan (PM, plain words, one recommendation) builds Parent OS in homebrain. Mission hc-phase1b runs autonomously (go: "go, with the school dates"; caps $150, 10 h until 22:37Z, 60 cont., features 5). Never ask Dan; assumptions → PRDs + docs/missions/hc-phase1b.md Decision log; park blocked [!].

## State (slice branches, not yet landed; all tests green in their worktrees)
- HC-5b slice/hc-5b, worktree /home/user/wt-hc-5b, commits 90d7b90 + 57a82a6 (review fixes applied: row-id error labels, exact-date tests, move-in-place test, runImport with separate try). Ready: amend/add `Review: ship`, land.
- HC-12 slice/hc-12, worktree .claude/worktrees/agent-a07e8e093c87ea441 (4cc1be6 + fix c3858f9: system_key-only match, TD-008/TD-009). Ready to land.
- HC-14 slice/hc-14, worktree .claude/worktrees/agent-a00fcfb83818a1f6f (020af0a). In review (with TD-003). Acceptance c1/c2 fail only from locked-helper bug (kids by order → Edial); test-writer told to pick by name.
- HC-15 slice/hc-15, worktree .claude/worktrees/agent-a5266666baf6136ae (ff3f5d2). Review = ship. Developer adding small fixes (refresh clamp ≥30 s, missing CF-Connecting-IP bucket, db.batch) + will return a public/sw.js diff. Cross-slice for me after landing: copy src/features/wall/public/{wall.html,wall.js,wall.css} to public/, check /wall serves wall.html (assets html_handling), apply sw.js diff (no app-shell fallback for /wall).
- TD-003 slice/td-003, worktree .claude/worktrees/agent-a3cef67f3ad2115e5 (3444113): env fail-closed, check before assets, path.relative containment; TD-003 ticked. In review.
- Acceptance: test-writer (slice/acceptance-1b, own worktree) writing tests/acceptance/hc-phase1b-*; told: old hc-phase1-loui wall tests c7-c13 superseded (pending only), new wall API (POST/DELETE/GET /api/app/wall/link, GET /api/wall/dates bearer), kids by name, attend card via systemKey, loui-week HTML default / ?format=json. Will return the admit procedure.
- Dan's notes: Cloudflare account exists; Claude is connected to assistant Gmail + Calendar (logged; app still needs Google OAuth client per ADR 0003 T14; connector-based invites = possible later PRD).
- Dashboard artifact URL (factory.json integrations.dashboard_url): https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D — gave to Dan; republish after landing (read live version first; generated file, publish unchanged).

## Next steps
1. Collect remaining reports (HC-12 fixes, HC-15 fixes, TD-003+HC-14 review, test-writer). Apply fixes via the slice developers.
2. Land in order: HC-5b, TD-003, HC-12, HC-14, HC-15 (+cross-slice public/ files), then admit acceptance tests (test-writer, vs merged temp worktree), regenerate docs index (`python3 scripts/docs_index.py`), `slices.py land` per slice, `acceptance.py baseline`, tick BACKLOG, push.
3. Then HC-19 rebrand (developer), then HC-16 rest (security-audit-run skill, docs/DEPLOY-CHECKLIST.md + rollback), then karen + jenny, `python3 scripts/mission_report.py hc-phase1b`, republish dashboard, short summary for Dan (go-live: Google OAuth client; confirm Gmail connector on scheduled triage task; verify 2027-28 holidays).

## Watch out
- Don't write PRD-exemption/waiver lines yourself. Never push/merge to main.
- check.sh: 1 template self-test fails (TD-001). metrics/history.jsonl gets modified by test runs: commit or ignore, don't let it block.
- Old hc-phase1-* PRDs are not usable for approval (ended mission); only hc-phase1b-* count.
