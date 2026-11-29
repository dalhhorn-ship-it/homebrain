# Handoff — 2026-11-29 ~15:30 — mission hc20 ACTIVE (branch mission/hc20 → push to origin claude/confident-maxwell-mcc7n6)

## Task
Dan (PM, plain words, one recommendation) builds Parent OS in homebrain. Mission hc20 runs autonomously: go typed by Dan in chat: "ok - move on with the normal build of brief hc20". Caps $100, 8 h (until 23:22Z), 50 continuations, features 1. Never ask Dan mid-mission; assumptions → PRD + docs/missions/hc20.md Decision log; park blocked [!]. Never push/merge to main (PR #1 already merged; new work needs a new PR later, only if Dan asks).

## State
- PRD docs/specs/hc20-connector-delivery.md approved by Dan (answers: one daily run; sender = assistant account; Drive folder confirmed, id in run config not code). ADR docs/decisions/0007-connector-delivery-and-access.md; slice rows in ADR 0004: HC-20a outbox+invites+results API (src/features/invites/, src/platform/feature.ts outboxSources hook, migrations/0017_*), HC-20b Drive import endpoint (src/features/holidays/), wave 2: HC-20c digest outbox (src/features/digest/, migrations/0018_*), HC-20d run prompt+runbook+stand-in runner (automation/delivery/), wave 3: HC-20e Access sign-in (src/features/auth/, src/env.ts; removes GOOGLE_*/ADAPTERS), HC-20f main agent: docs/DEPLOY-CHECKLIST.md.
- Brief picks: keep link-scrubbed summaries in digest (parents only); Drive-sourced dates arrive proposed → review queue; no extra Sunday run; wall gets its own Access bypass (/wall, /api/wall/*).
- HC-20 marked [~]. Acceptance baseline 99. CI on GitHub works now (gate + tests); gate reads trailers anywhere (HC-21).
- danfactory PR #2 (learnings PRD) awaits Dan's approve in session_01JD4gekYsv8mQNgihA15aHh.

## Next steps
1. Wave 1: test-writer (tests/acceptance/hc20-connector-delivery/) + developers HC-20a, HC-20b in worktrees → reviewers → fixes → land with `slices.py land --slice HC-20a|HC-20b` (gate ~2.5 min) → push.
2. Wave 2: HC-20c, HC-20d. Wave 3: HC-20e. Then HC-20f checklist, admit acceptance tests, karen + jenny, `python3 scripts/mission_report.py hc20`, short summary for Dan.

## Watch out
- Commit trailers in ONE final paragraph. Use `git commit -F <file>` for messages with quotes.
- Don't write PRD-exemption/waiver lines or remove CI checks yourself (classifier blocks; ask Dan).
- Wait with foreground `timeout 570 bash -c 'until …; do sleep 15; done'`, not by ending turns.
- Before the mission stops: admit or retire pending acceptance tests.
