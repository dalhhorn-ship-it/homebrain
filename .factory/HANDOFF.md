# Handoff — 2026-11-29 — mission hc-phase1b ACTIVE, PRDs done, next: wave A build (branch mission/hc-phase1b → pushed to origin claude/confident-maxwell-mcc7n6)

## Task
Dan (PM, plain words, one recommendation) builds Parent OS (formerly Home Copilot) in homebrain. Mission hc-phase1b runs autonomously: never ask Dan; record assumptions in PRDs + docs/missions/hc-phase1b.md Decision log; park blocked items [!].

## State
- Mission hc-phase1b started 2026-11-29, go words (typed by Dan in chat): "go, with the school dates". Caps $150, 10 h (until 2026-11-29T22:37Z), 60 continuations, features 5. `python3 scripts/mission.py status`.
- Five PRDs written + approved by mission (commit c847b6d): docs/specs/hc-phase1b-school-dates.md (HC-5b), hc-phase1b-invites.md (HC-12), hc-phase1b-loui.md (HC-14, HC-15), hc-phase1b-rebrand.md (HC-19), hc-phase1b-release.md (HC-16). BACKLOG M1 links updated. Old hc-phase1-* PRDs are NOT usable (approved by ended mission; guard needs `hc-phase1b-` prefix).
- Cloudflare account exists (Dan); Git integration connected by Dan at first deploy.
- HC-5b data (from Dan's Drive file tercleeff-praktische-informatie.md, Ter Cleeff 2026-27): fix holidays.json herfst 2026-10-10..18, voorjaar 2027-02-19..28, zomer 2027-07-10..08-22; add data/holidays/school-calendar.json with 7 study days (2026-09-16, 11-17, 2027-01-04, 02-18, 03-30, 04-23, 06-11); wire importSchoolCalendar into src/features/holidays/server.ts job (test expects counts read 43 → update). Public school info, no child data.

## Next steps
1. Wave A in parallel (developers in worktrees, own slice paths per ADR 0004): HC-5b (small), HC-12, HC-14, HC-15, + one test-writer for acceptance tests of all five PRDs. Mark items [~] first.
2. Then HC-19 rebrand, then HC-16 (TD-003 first, security-audit-run skill, docs/DEPLOY-CHECKLIST.md + rollback).
3. Then karen + jenny, then `python3 scripts/mission_report.py hc-phase1b`, then a plain summary for Dan: shipped, parked, his go-live todo (Google OAuth client for assistant account, attach Gmail connector to scheduled triage task; verify 2027-28 holidays).
4. Loop that worked: mark [~] → developers in worktrees (reset to mission tip; `bash tools/with-deps.sh true`) + one test-writer → reviewers → fixes → amend `Review: ship` → test-writer admits vs merged temp worktree (temporary reference_command) → regenerate docs index → `slices.py land` → `acceptance.py baseline` → tick → push (`git push origin mission/hc-phase1b:claude/confident-maxwell-mcc7n6`). `slices.py land` shows only the last 8 gate lines.
5. Settled designs: see PRDs (HC-12 targets.ts workFree/workBusy; HC-14 /api/app/loui-week + /print; HC-15 /api/app/wall/link, /api/wall/dates, public/wall.html).

## Watch out
- Don't write PRD-exemption/waiver lines yourself. Never push/merge to main.
- check.sh: 1 template self-test fails (TD-001).
- Landing page PRD (docs/specs/landing-page.md) awaits Dan; out of scope.
