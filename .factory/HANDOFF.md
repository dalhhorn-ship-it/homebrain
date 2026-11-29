# Handoff — 2026-11-29 ~16:40Z — mission hc-connectors ACTIVE (go: "go", typed by Dan in this session)

## Task
Dan (PM, plain words, one recommendation) builds Parent OS in homebrain. Mission hc-connectors (docs/missions/hc-connectors.md) runs autonomously: HC-20a/b/c real delivery via Claude connectors without a Google OAuth client. Caps $80, 8 h (until 2026-11-29T23:41Z), 50 continuations, feature cap 3. Never ask Dan; assumptions → PRDs + mission Decision log; park blocked [!]. Never push/merge to main.

## State
- Local branch `mission/hc-connectors`, push with `git push origin mission/hc-connectors:claude/loving-cerf-6vyp4e` (only allowed remote branch).
- Done + committed: PRDs docs/specs/hc-connectors-{delivery,access,drive}.md (approved by mission); ADR 0007 accepted (description marker `[parent-os:key=<idemKey>]` + stored connector event id; no client ids); ADR 0003 rows T5', T14', T17–T22; GOAL.md Drive line; BACKLOG HC-20a/b/c `[ ]`; live connector check done (decision log). check.sh green at 4b2bd33.
- Acceptance tests WRITTEN, NOT ADMITTED (committed in the commit after this note): tests/acceptance/hc-connectors-{delivery (14, fakes.ts has drainOutbox), access (6), drive (4: c1,c2,c4,c5; c3 unlocked)}. Existing locked tests got `await drainOutbox(t)` (invites, work-invites, digest, noise-budget, rebrand) → commit carries `Acceptance-Change:` trailer. Ambiguities settled in decision log (config.json tool lists, POST /errors for Drive skips, drive: messageId without from).
- Run: `bash tools/with-deps.sh npx vitest run --config vitest.acceptance.config.ts tests/acceptance/hc-connectors-delivery tests/acceptance/hc-connectors-access tests/acceptance/hc-connectors-drive`
- Digest timing: HC-13's Sunday 19:00 stands (brief said "Sunday morning"; flag in report).
- Docs index is at its 3000-token budget (factory.json pinned to template defaults by tests; trim curated block / PRDs, don't change factory.json).

## Next steps
1. HC-20a built in worktree /home/user/wt-hc-20a (branch slice/hc-20a, merged with mission branch, docs index regenerated e848e38): delivery 14/14 + all old suites pass; only 20b/20c tests fail (expected). Gate open items: reviewer verdict (agent running) → fix blockers → commit with `Review: ship` trailer; then fast-forward/merge slice into mission/hc-connectors, `python3 scripts/acceptance.py baseline`, push. Gate prd check warns (advisory) on HC-20a commits — unexplained, check `_prd.approving_slug`.
2. Admitted 22 (delivery 14, access 5, drive 3); access c4 + drive c2 retired (need unit tests in their slices: JWKS fail-closed cases; Drive dedupe by `drive:<id>@<mtime>`). Drive c2 criterion now has no locked test (note in report).
3. Then HC-20b (Access, migration 0018) and HC-20c (Drive; add Drive tools + folderId to automation/triage/config.json created by 20a) — can run in parallel worktrees.
4. Add TD-026 (acceptance --reference-dir no-op for vitest; upstream to danfactory) after 20a lands (20a added TD-023..025).
5. karen + jenny; `python3 scripts/mission.py report`; republish dashboard https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D.

## Watch out
- Scope out: real sends, real calendar changes, creating scheduled task / Access app / cloud resources, HC-17, HC-18, landing page.
- Code edits need a [~] backlog item linked to an approved hc-connectors-* PRD (write guard).
- Waiting: foreground `timeout 570 bash -c 'until …; do sleep 15; done'`.
- Before stopping: admit or retire pending acceptance tests.
