# Handoff — 2026-11-30 — after mission ipad-kanban; HC-28 PRD awaiting approval

## State
- main = 7a45c48 (mission ipad-kanban). Live works (no 1101 seen by Dan 2026-11-30). Migration 0018 applied live.
- Work branch claude/dazzling-pasteur-5i1cby is ahead of main with: fix(db) nullSafeDb (D1 rejects undefined binds; holiday import failed live every 15 min) + holiday job at most once per 24h. NOT on main yet: waiting for Dan's "push".
- Live D1 data added (add-only): first mail batch (5 dates, 2 cards, 47 summaries), card "Edial opgeven voor voetbal (vanaf maart)" (system_key manual:edial-voetbal-2027), test mail Groep 6 Klassenbrief 4: Loui topografie Groningen 2026-12-07, Engels song 5 2026-12-16, one practise card each.
- PRD docs/specs/calendar-recurring-maillinks.md (HC-28, M5) APPROVED 2026-11-30 ("ok bouw"); 28 criteria. Build plan: test-writer locks tests, then slice 1 Schema (table 0019, /api/app/schedule, Meer→Schema, seeds, exceptions) ‖ slice 3 (mail links rfc822msgid, kanban default Alles, tests per kid); then slice 2 (per-kid week Loui/Edial incl. Binnenkort, school line, short Wednesday, Kalender/Overzicht occurrences + holiday tints). Was: holiday/study-day tints, Saturday karate (Loui) + judo (Edial, until 2027-02-27) 09:45, "Open mail" link via rfc822msgid, kanban default "Alles", tests grouped per kid. 3 open questions (holidays continue? invites? 1 hour?) with defaults yes/no/yes.

## Open
- Dan: Cloudflare Access session duration → 1 month (told him the steps).
- Tests get 1 practise card; GOAL says 2–3 practise moments: check triage/plan logic.
- TD-035, TD-036.

## Watch out
- PRD gate: no HC-28 code before Dan's explicit ok. Pushing main needs Dan's explicit ok each time.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
