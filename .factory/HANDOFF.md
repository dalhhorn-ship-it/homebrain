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
1. HC-20a LANDED on mission/hc-connectors (merge 2c45b17, baseline 115 at 3d94999; gate PASS, Review: ship after fixes b49e508).
2. HC-20b built in /home/user/wt-hc-20b (slice/hc-20b) and HC-20c in /home/user/wt-hc-20c (slice/hc-20c), both based on slice/hc-20a; reviewers running. After ship: in each worktree `git merge --no-edit mission/hc-connectors` (BACKLOG conflict: keep 20a [x], own item [x]), `python3 scripts/docs_index.py`, commit with `Review: ship`, `python3 scripts/gate.py --base mission/hc-connectors`, then merge into mission branch, `python3 scripts/acceptance.py baseline`, push. 20c config.json Drive tool names are guesses (G2).
3. Then: jenny + karen; `python3 scripts/mission.py report` (mention: digest 19:00 vs brief "morning"; retired access c4/drive c2 → unit tests; drive c3 no locked test; TD-028 admission tooling; go-live G1/G2/G3; login screen still says "Inloggen met Google"); mark mission done; republish dashboard https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D; remove worktrees.

## Watch out
- Scope out: real sends, real calendar changes, creating scheduled task / Access app / cloud resources, HC-17, HC-18, landing page.
- Code edits need a [~] backlog item linked to an approved hc-connectors-* PRD (write guard).
- Waiting: foreground `timeout 570 bash -c 'until …; do sleep 15; done'`.
- Before stopping: admit or retire pending acceptance tests.
