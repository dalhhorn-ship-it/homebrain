# Handoff — 2026-11-30 (late) — HC-34/35/36 built on branch, HC-37 building

## State
- main = 58465f4 (unchanged this session). Work branch `claude/inspiring-lovelace-sidoet` (pushed). Nothing pushed to main; each push to main and each live schema/data change needs Dan's explicit yes.
- HC-34 toets subtitle: done, reviewed "ship", ticked.
- HC-35 top tabs / Schema week / Things to do / phone Menu (PRD top-tabs-schema-nieuws-things, ADR 0015): built, 47/47 own tests, older locked tests revised, review + browser findings fixed (tab row under the top bar 744-1179 px, createDate works without 0024 unless notes are set). Left: tick after final gate.
- HC-36 three practice cards (PRD toets-three-practice): built, 15/15, review fixes in. Top-up of existing tests = POST /api/automation/v1/practice-topup ({} dry run, {"apply":true}); only at Dan's yes.
- HC-37 wall "Mijn week" + A4 print + Saturday mail (PRD wallboard-my-week, ADR 0016): 75 tests admitted (failing until built); developer builds all slices in an isolated worktree (background). On return: merge its branch, run `npx vitest run --config vitest.acceptance.config.ts tests/acceptance/wallboard-my-week`, fix, have test-writer revise superseded locked tests (hc-phase1b-loui c5/c8/c9, kidweek c35-c38), reviewer, browser test, baseline.
- HC-38 settings matrix (PRD settings-channel-toggles) APPROVED "akkoord" 2026-11-30 with recommended answers; test-writer first, build after HC-37 review. HC-39 = four small UI fixes Dan said "oppakken" (bugfix, commit trailer `PRD-Exempt: bugfix, user asked in chat`).
- HC-37 state: merged, 75/75. Wall browser test (scratchpad/uitest3) passed except: (1) kid's tests/events made with + Plan are layer `cockpit` and never reach wall/print/mail (my-week only takes visibility=family): Dan answered "toon alle toetsen" -> PRD wallboard-my-week Revision 2 (all confirmed tests of the kid or without a kid, any layer; AC25) TO BUILD after the running fix round (test-writer first); (2) ticked tile vanishes with >7 tasks; (3) revoked state leaves controls. A developer (background, main checkout) is fixing: weekmail hour 7 no jitter, confirmed-only day notes, stable tile order, revoked state, Content-Length check, TD notes, plus HC-39 four UI fixes. Then: commit, run all acceptance, baseline, tick HC-35/36/37/39, full gate `python3 scripts/gate.py --no-record`, ask Dan for push. Dan said yes to hiding School on a confirmed study day (wall rev 2 AC26, Schema rev 1 AC20 in top-tabs PRD): TO BUILD in the same follow-up.
- HC-38 settings matrix: PRD + revision 1 APPROVED ("ok voor de herziening", one Weekmail column). ADR 0017 (reuse calendar_settings; migration 0026 settings_audit needs Dan's yes; core/channels.ts; slices store+API+Agenda, matrix UI, wall, weekmail). 70 tests admitted (rev 1, adapters per ADR 0017, first check). NEXT: build from PRD+ADR alone in a worktree AFTER the fix round and the rev-2 work are merged (same files: my-week.ts, weekmail, digest, invites); then test-writer retires/revises the superseded HC-23 suite tests/acceptance/calendar-kind-settings (12 tests on /settings/calendars).
- Draft PRD docs/specs/wallboard-both-kids.md (Dan's wireframe: "Allebei" view with one row per kid + two task panels; default Allebei; after HC-37) presented, WAITING for approval + 2 questions.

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
