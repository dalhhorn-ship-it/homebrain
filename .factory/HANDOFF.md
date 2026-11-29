# Handoff — 2026-11-29 ~15:45Z — mission hc-connectors ACTIVE (go: "go", typed by Dan in this session)

## Task
Dan (PM, plain words, one recommendation) builds Parent OS in homebrain. Mission hc-connectors (docs/missions/hc-connectors.md) runs autonomously: HC-20 real delivery via Claude connectors without a Google OAuth client. Caps $80, 8 h (until 2026-11-29T23:41Z), 50 continuations, feature cap 3 (PRDs `hc-connectors-*`). Never ask Dan; assumptions → PRDs + mission Decision log; park blocked [!]. Never push/merge to main.

## State
- Local branch `mission/hc-connectors`, pushed to origin `claude/loving-cerf-6vyp4e` (the only allowed remote branch): `git push origin mission/hc-connectors:claude/loving-cerf-6vyp4e`.
- Commits: 16bfb9a draft PRD + ADR 0007; next commit = mission file.
- Draft PRD: docs/specs/hc-connectors-delivery.md (16 criteria, 3 slices, Status: draft). ADR: docs/decisions/0007-connector-delivery.md (proposed; architect agent may still have been finishing it — check it is complete).
- HC-20 in docs/BACKLOG.md M1 is `[ ]`, linked to the PRD.
- Go accepted recommended answers: one dedicated "Parent OS input" Drive folder (update GOAL.md: Drive was "unused"/non-goal); daily delivery after triage + Sunday morning digest; title+date fallback match if events can't carry our key.

## Next steps
1. product-manager: split into ≤3 PRDs (hc-connectors-delivery, hc-connectors-access, hc-connectors-drive), settle open questions with the answers above, set `Status: approved · 2026-11-29 · by mission hc-connectors`, backlog items (HC-20 split, e.g. HC-20a/b/c) linked from M1, mark `[~]` when building. Update GOAL.md Drive line.
2. architect: finalise ADR 0007 (accepted), add threat rows to ADR 0003 (T14 superseded in part).
3. Live check (this session's connectors): create + delete one test event on the assistant calendar (does create_event keep a key, e.g. in description/extended props?), one unsent Gmail draft. Log result in Decision log.
4. test-writer + second reading → `python3 scripts/acceptance.py admit <slug> --reference-dir DIR`.
5. developers in slices per ADR 0004/0007 (`scripts/slices.py`), reviewer + gate each landing; karen + jenny; `python3 scripts/mission.py report`; republish dashboard https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D.

## Watch out
- Scope out: real sends, real calendar changes beyond the one test event, creating scheduled task / Access app / cloud resources, HC-17, HC-18, landing page.
- Code edits need a [~] backlog item linked to an approved hc-connectors-* PRD (write guard).
- Waiting: foreground `timeout 570 bash -c 'until …; do sleep 15; done'` instead of ending turns.
- Before stopping: admit or retire pending acceptance tests.
