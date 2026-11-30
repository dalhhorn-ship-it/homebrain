# Handoff — 2026-11-30 (late) — HC-34/35/36 built on branch, HC-37 building

## State
- main = 58465f4 (unchanged this session). Work branch `claude/inspiring-lovelace-sidoet` (pushed). Nothing pushed to main; each push to main and each live schema/data change needs Dan's explicit yes.
- HC-34 toets subtitle: done, reviewed "ship", ticked.
- HC-35 top tabs / Schema week / Things to do / phone Menu (PRD top-tabs-schema-nieuws-things, ADR 0015): built, 47/47 own tests, older locked tests revised, review + browser findings fixed (tab row under the top bar 744-1179 px, createDate works without 0024 unless notes are set). Left: tick after final gate.
- HC-36 three practice cards (PRD toets-three-practice): built, 15/15, review fixes in. Top-up of existing tests = POST /api/automation/v1/practice-topup ({} dry run, {"apply":true}); only at Dan's yes.
- HC-37 wall "Mijn week" + A4 print + Saturday mail (PRD wallboard-my-week, ADR 0016): 75 tests admitted (failing until built); developer builds all slices in an isolated worktree (background). On return: merge its branch, run `npx vitest run --config vitest.acceptance.config.ts tests/acceptance/wallboard-my-week`, fix, have test-writer revise superseded locked tests (hc-phase1b-loui c5/c8/c9, kidweek c35-c38), reviewer, browser test, baseline.
- HC-38 settings matrix (PRD settings-channel-toggles) APPROVED "akkoord" 2026-11-30 with recommended answers; test-writer first, build after HC-37 review. HC-39 = four small UI fixes Dan said "oppakken" (bugfix, commit trailer `PRD-Exempt: bugfix, user asked in chat`).
- HC-37 state: merged, 75/75, all 547 acceptance pass, baseline 551. Reviewer: fix first = weekmail.ts WEEKMAIL_HOUR 8 -> 7 and drop jitter (PRD/ADR already say 07:00; also RUNBOOK text, ADR 0016:41 open note); nice: my-week.ts:62 day notes only from `confirmed` dates; wall/server.ts:96 check Content-Length before reading the body; TECH-DEBT notes for non-atomic at-most-once (my-week/server.ts:44), setCardDone untick -> todo, old loui-week print route. Do these + HC-39 in ONE developer run after the wall browser test (uitest3) returns; test-writer already moved weekmail tests to 07:00.
- HC-38: ADR 0017 written (reuse calendar_settings with calendars wall/weekmail and kinds schedule/taak/oefenen/meenemen; migration 0026 settings_audit; core/channels.ts predicate; slices store+API+Agenda, matrix UI, wall, weekmail). It found the PRD's default matrix wrong vs code -> PRD REVISION 1 proposed (wall defaults off for Verjaardagen/Deadlines/Overig; Saturday mail = Wandscherm AND Weekmail; own change log; AC1,3,4,10,12 changed, AC15-17 new), presented to Dan, WAITING for approval of revision 1 + one question (one Weekmail column vs a fourth Zaterdagmail column). Do not build HC-38 before that. Test-writer (background) wrote tests from the pre-revision PRD: must follow the revision.

## Open with Dan
- Weekmail: Dan said ok to 07:00 (PRD updated). TODO: WEEKMAIL_HOUR=7 with jitter ending before 07:15, test-writer updates weekmail tests (08:00 -> 07:00).
- Live changes needing his yes at ship: migrations 0023 (School seed), 0024 (date notes), 0025 (wall ticks, before HC-37 S2 code), the practice top-up.
- Offered: minor older UI issues (Overzicht agenda overlap at 744/768, Judo entry lacks Beëindig, tiny phone search icon, month view starts 5 weeks early).
- Earlier open items (HC-33 slices 4-8 on branch ccr-f66ed294-lykon3 not on main; delivery config REPLACE_WITH_ ids; 'Uitnodigingen FOUT' in run reports) are untouched.

## How to work here
- PRD gate: product-manager PRD -> present -> explicit approval -> test-writer -> build. Dan approves with "akkoord"/"go".
- Second reading: `acceptance.py admit --reference-dir` does not work for vitest suites; build from the PRD alone in a worktree, merge, then run the suite. Admit new tests BEFORE merging the build (they must fail first); for HC-35 this was done from a detached worktree at the pre-build commit.
- Agent worktrees start on an old "Initial commit": tell them to `git reset --hard claude/inspiring-lovelace-sidoet` and symlink node_modules.
- Never edit the manifest while a test-writer runs (race). Six older "missing" ids (renamed titles) need a decision; left as is.
- check.sh: doc budgets (always-loaded <= 2500 tokens: keep this note short; docs/DEPLOY-CHECKLIST.md is over its budget and needs trimming by doc-keeper) and test_pack.Bootstrap (red while wallboard tests fail).
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
