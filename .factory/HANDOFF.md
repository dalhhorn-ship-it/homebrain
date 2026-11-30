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

## Kanban toets subtitle (2026-11-30)
- Dan asked: kanban cards always show the toets date in a subtitle. PRD draft docs/specs/kanban-toets-subtitle.md ("Toets: di 8 dec" under the title in Bord, Lijst, Overzicht; server adds testDay to CardView; no migration). Presented in chat, WAITING for Dan's approval. No code yet. Branch claude/inspiring-lovelace-sidoet.
- On approval: Status approved, BACKLOG item [~], test-writer, then build (views.ts toCardView/buildTasks/buildOverview, server.ts single-card responses, TaskBoard.tsx KanbanCard + TaskRow).
- Dan also asked (2026-11-30): Schema, Schoolnieuws and Uitjes ("Things to do") as top tabs; Schema shows all 7 days incl. school; uitjes always with source link + "+ Agenda". PRD draft docs/specs/top-tabs-schema-nieuws-things.md (3 slices, build order 2,1,3), presented, WAITING for approval + 3 answers (school hours per kid, phone tab row, notes field on Plan sheet = storage change). Revises uitjes-ideas non-goals. No code.
- 2026-11-30 Dan: "akkoord" (sent after the top-tabs PRD + reminder of the subtitle PRD) -> HC-34 (kanban-toets-subtitle) and HC-35 (top-tabs) approved, [~] in BACKLOG. His answers: phone = hamburger menu; school 08:30-14:30, Wed 08:30-12:00 (assumed both kids). Notes field taken per recommendation; live migration + live School seed still need Dan's explicit yes.
- Two more PRD drafts NOT yet approved: docs/specs/wallboard-my-week.md (wall becomes "Mijn week" with tick-off; wall token is read-only per ADR 0003 so needs architect + ADR; 3 open questions) and docs/specs/toets-three-practice.md (3 practice cards at 10/5/1 days before; 2 open questions).
- HC-35 design: ADR 0015 (docs/decisions/0015-top-tabs-and-event-notes.md): topTabs in registry, openSection in App.tsx, PhoneMenu in chrome.tsx; migrations 0023_school_seed (any time after Dan's yes) and 0024_date_notes (live BEFORE slice 3 merges); only checked "Bron: <url>" goes to the family calendar description (departs from PRD; update ADR 0007 T18); ideas.ts parser; weekGrid() in schedule/domain/week.ts. Slice 1 must skip School in loui-week (week.ts:64,89-92). Asked Dan: hide School in Overzicht/Kalender (recommended).
- HC-34: acceptance tests written (19, tests/acceptance/kanban-toets-subtitle/, first check admitted, reference null). Second reading = developer building from PRD alone in an isolated worktree (background); then `python3 scripts/acceptance.py admit kanban-toets-subtitle --reference-dir <worktree>`, commit with `Acceptance-Change: kanban-toets-subtitle` + `Refs: HC-34`, merge the worktree commit if the locked tests pass on it. Test-writer questions to add to manifest: c5 deleted date untestable (no deleteDate), c3 done only in Lijst, no markup hook named, c8 only HTTP views + PATCH.
- HC-35 acceptance tests: test-writer running (background), will list contradicted locked tests in older suites.
- wallboard-my-week.md revised with Dan's "A4 geprint ... email dit elke zaterdag naar mij": slice A print (parent zone, landscape, one page per kid), slice B Saturday mail to Dan only (coming week, 08:00, kill switch `weekmail`). Still draft.
- HC-35 acceptance tests written, NOT admitted: tests/acceptance/top-tabs-schema-nieuws-things/ (47 tests, 19 criteria; questions.json = 17 PRD questions to merge into manifest `questions`; contradicted-tests.json = locked tests in ipad-kanban-layout, mobile-ux-act-paths, uitjes-ideas that the PRD supersedes: have test-writer revise them with an Acceptance-Change trailer, never edit them ad hoc). Likely fails-on-reference: c5, c11, c15-19.
- HC-35 build: one developer builds all 3 slices from PRD + ADR 0015 alone in an isolated worktree (background) = second reading; then admit with --reference-dir <worktree>, fix, merge. School hidden in Overzicht/Kalender built as assumption (asked Dan, no answer yet). Migrations 0023/0024 never applied live without Dan's yes.
