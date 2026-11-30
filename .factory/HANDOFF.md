# Handoff — 2026-11-30 — HC-28 building; HC-29 draft; delivery test

## State
- main = 58465f4 (2026-11-30): squash of HC-29 Quick-Plan modal, HC-30 HTML digest, HC-23 calendar kind settings, on top of HC-33 (babf11e). Migration 0022 applied live first at Dan's 'Ja'. Gate PASS on the squash. Earlier live: HC-32 dab4453, HC-31 4d4ed36 (0021), HC-28 bc1786f (0019, 0020), D1 null-bind fix 798da0d.
- Work branch claude/dazzling-pasteur-5i1cby has main merged back (7ae5ce7).
- HC-23: personal (dan/partner) rows stored but not yet used: needs personal delivery targets (calendarKey) + delivery config. TD-037, TD-039.
- Offered Dan: a test digest in the new HTML design to dalhhorn@gmail.com.

## Open
- Test invite + digest sent to dalhhorn@gmail.com 2026-11-30 (OK). Digest '- - ' bug fixed on branch. 'Uitnodigingen FOUT' in run reports not yet investigated. Delivery config.json still REPLACE_WITH_ calendar ids.
- Live data 2026-11-30: Edial class letter dates (Sinterklaas 4 Dec 13:00, kersttrui + kerstdiner 17 Dec, last school day 18 Dec 12:00, instroomgroep 5 Jan, juffendag 10 Feb, schoolfotograaf 5 Apr; dedup_key manual:*) + card doosjes/inpakpapier due 3 Dec.
- Social Schools: not logging in. Drive folder 'Key docs' (1MXzSheMWOHFJ7Bg1fwfW-zjcs104pQhB) is now drive.folderId for newsletters AND holds uitjes.md (Dan's own weekly Claude task writes it). Standing card manual:socialschools-nieuwsbrief-drive set done after HC-32 went live.
- Dan: Cloudflare Access session duration → 1 month (told).

## HC-33 phone act paths (was HC-32 in commits/TDs; PRD docs/specs/mobile-ux-act-paths.md, approved "Ok bouw" 2026-11-30)
- main = a59b74e: slices 1-3 + review fixes, pushed at Dan's "Push to main" 2026-11-30. Live not confirmed: factory.json has no production_url, deploy-watcher could not check; GitHub `gate` was still running.
- Branch ccr-f66ed294-lykon3 (pushed): ALL 8 slices built + review fixes (slices 4-6: 0bb356d b5fd314 fadfb75; 7-8: b45c265 8ce549b c7dae86; review follow-ups e33a58c; gate lint/secret fixes b21c251 4af87ef). Acceptance 340/340, check ok, lint clean, no migration. Slices 4-8 NOT on main.
- main's GitHub `gate` is RED on a59b74e (lint + secret-in-diff, both fixed on the branch; `review-missing`). Cloudflare builds succeeded, so slices 1-3 are live. Lesson: run the FULL `python3 scripts/gate.py --no-record` before any push to main, not `--only`.
- Next: final reviewer over d2c923b, b45c265..c7dae86, e33a58c → `Review: ship` trailer (policy docs/policies/merge-gate.md) → full gate green → `acceptance.py baseline` → ask Dan for "push" (slices 4-8) → karen/jenny, tick HC-33. Dan to check on his phone: sign-in behind Cloudflare Access when offline/expired (TD-044a), iOS zoom, keyboard over sheets.
- Second reading of the locked tests never ran (TD-040). Sub-agents sometimes rewrite coordinator WIP commits: after each agent, `git fetch` and merge, never force-push.
- Local demo: `npm run dev`, then "Demo-account (alleen lokaal)"; in-memory DB reseeds on restart.

## Watch out
- PRD gate: HC-29, HC-30 no code before Dan's ok. Each push to main needs Dan's explicit ok. Live schema changes need Dan's explicit yes.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.

## Session 2026-11-30 (branch claude/inspiring-lovelace-sidoet, pushed)
- HC-34 toets subtitle (docs/specs/kanban-toets-subtitle.md, approved "akkoord"): built (cherry-pick of a2d84ca + one-string subtitle fix in src/ui/components.tsx), 19/19 acceptance pass. Committed 087fc20, ticked. Left: reviewer.
- HC-35 top tabs (docs/specs/top-tabs-schema-nieuws-things.md, approved "akkoord"; ADR 0015): BUILT and merged into the branch (merge + fix commit); own suite 47/47 pass in the main checkout. `admit --reference-dir <worktree>` rejected everything as fails-on-reference because agent worktrees have no node_modules: second reading was done instead by running the suite on the merged PRD-only build; tests still need `admit`/baseline bookkeeping (try admit with the main checkout as reference). A test-writer (background) is revising ~86 superseded older locked tests (phone bottom bar -> Menu, Meer sections moved, School seed count); commit its work with Acceptance-Change lines for the slugs it names. questions.json still to merge into manifest. School hidden in Overzicht/Kalender via HIDE_SCHOOL_IN_AGENDA (Dan agreed). Migrations 0023 (School seed) and 0024 (date notes; live BEFORE the slice 3 code deploys) need Dan's explicit yes. Not yet checked in a real browser (744 px tab bar, phone menu): run ui-comprehensive-tester. TD-045 logged.
- Approved by Dan "Akkoord go" 2026-11-30 (recommended answers; School hidden in Overzicht/Kalender confirmed), HC-36 and HC-37 [~]; no push to main yet: docs/specs/wallboard-my-week.md (Mijn week wall with tick-off, A4 print, Saturday mail to Dan; needs ADR, wall token is read-only today) and docs/specs/toets-three-practice.md (3 practice cards at 10/5/1 days).
- Worktree agents start on an old "Initial commit": tell them to reset/merge to the branch first. Subtitle tests need the text in one string node.
- HC-36 (3 practice cards): 15 acceptance tests admitted (first check); developer building from PRD alone in a worktree (background). Then run the suite on it, merge. Contradicted locked test: hc-phase1-review-runs c6 (expects 2 practise cards). One-off top-up action only at Dan's yes.
- HC-37 (wall Mijn week): ADR 0016 being written (background); 63 tests in tests/acceptance/wallboard-my-week/ NOT admitted, adapters in helpers.ts throw NOT_NAMED until completed from ADR 0016 (wall week route, tick route, Print beide route) by test-writer; then `admit wallboard-my-week`. 9 PRD questions + contradicted tests (hc-phase1b-loui c5,c8,c9,(c7,c1,c3); mobile-ux-act-paths kidweek c35-c38) still to be recorded in manifest `questions`. Build after HC-35 merges (needs weekGrid).
