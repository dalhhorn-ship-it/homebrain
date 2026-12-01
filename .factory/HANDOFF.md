# Handoff — 2026-12-01 — HC-33 live; PRDs HC-44/45/46 waiting; triage gap found

## Task
Dan: "do it all except linking work calendars" (PM advice: finish HC-33, delivery config, top-up, HC-40 polish). Since then he has also asked for swipe-to-discard (HC-46), and wants to know why a forwarded mail with more toetsen was not processed.

## State
- origin/main = 891056a (HC-33 follow-ups squash, `Review: ship`, gate PASS, pushed at Dan's "push"). The deploy-watcher was launched in the background; its result has not been reported yet. No migrations.
- Work branch `ccr-bb1a4974-krxz26` = main + docs (PRD drafts HC-44, HC-45, HC-46 in docs/specs/; backlog lines under M6, unticked).
- HC-33 ticked. Amendment A1 is superseded by HC-37 rev 2/HC-40 (note in docs/specs/mobile-ux-act-paths.md:206). Leftovers are logged as TD-054..TD-056.
- setSeen has moved to a useEffect (src/features/my-week/ui/section.tsx), reviewed: ship.

## Waiting on Dan
1. Approve HC-44 (delivery without work invites; default `null`), HC-45 (+N meer; 7 everywhere, Allebei print keeps 8), HC-46 (swipe discard; defaults in the spec). No code before he says yes.
2. Practice top-up dry run: he runs the curl from automation/triage/RUNBOOK.md:20 and sends us the counts.
3. How he started yesterday's triage run (Cowork or by hand), so the daily 06:30 triage task gets created in the same place.
4. Familie calendar id + both parent addresses (after HC-44).

## Findings (prod D1 794a49a7…, read-only via Cloudflare MCP)
- Triage: there is no scheduled triage task in this account's list_triggers. The last run was fa472fee on 2026-11-30 06:28Z, 1 mail (Klassenbrief 4 → Groningen 7 dec, Engels song 5 16 dec, both `proposed`, cockpit). Klassenbrief 9 (gmail id 1a22b5a7cdf1f24f; 5 more tests Jan–Mar) and Klassenbrief 10 (1a22b58aa204324b) arrived at 07:25Z, after that run: they are unprocessed.
- BUG to fix (PRD-exempt bugfix): holiday-import fails every row with `D1_TYPE_ERROR: Type 'undefined' not supported` (run_reports 30 Nov). Probably an undefined bind in src/features/holidays/domain/import.ts upsert/createDate (e.g. notes/end). Write a failing test first.

## Watch out
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&` (memory note). Don't link work calendars (late game).
- Ship: squash onto origin/main, gate.py --no-record PASS, trailers, push only on Dan's "push".
