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
1. Second reading: a fresh agent (no access to the tests) writes a throwaway implementation from the PRDs alone into a scratch dir (or `python3 scripts/acceptance.py second-reading <slug>`), then `python3 scripts/acceptance.py admit hc-connectors-<delivery|access|drive> --reference-dir DIR`. Drive c2 may be rejected `passes-without-behaviour` (fine: retire it, note in report).
2. Mark HC-20a `[~]`, build slices per ADR 0007 build order (DL-1 outbox/zone/token/PAUSED=delivery; DL-2 publisher; DL-3 digest; DL-4 automation/delivery prompt+config; DL-5 Access; DL-6 Drive) with developers (`scripts/slices.py`), reviewer + `gate.py` each landing.
3. TECH-DEBT: old Google OAuth config/session table/ADAPTERS kept unused; G1 real Gmail send, G2 tool-restricted scheduled run, G3 Dan's calendars/Access steps → docs/DEPLOY-CHECKLIST.md.
4. karen + jenny; `python3 scripts/mission.py report`; republish dashboard https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D.

## Watch out
- Scope out: real sends, real calendar changes, creating scheduled task / Access app / cloud resources, HC-17, HC-18, landing page.
- Code edits need a [~] backlog item linked to an approved hc-connectors-* PRD (write guard).
- Waiting: foreground `timeout 570 bash -c 'until …; do sleep 15; done'`.
- Before stopping: admit or retire pending acceptance tests.
