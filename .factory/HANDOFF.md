# Handoff — 2026-11-30 — UX review done; HC-29 PRD awaiting Dan's approval

## State
- main = 7a45c48 (mission ipad-kanban). Live works. Migration 0018 applied live.
- Branch claude/dazzling-pasteur-5i1cby ahead of main: fix(db) nullSafeDb + holiday job max once per 24h. NOT on main: waiting for Dan's "push".
- Branch ccr-f66ed294-lykon3 (pushed): docs/reviews/ux-review-2026-11-30.md (+40 screenshots; no blockers, 8 major, 3 minor) and draft PRD docs/specs/mobile-ux-act-paths.md (HC-29, new milestone M6, 8 slices, 66 criteria, covers review items 1-11). Shown to Dan in chat 2026-11-30; NOT approved yet.
- HC-28 PRD docs/specs/calendar-recurring-maillinks.md APPROVED 2026-11-30 ("ok bouw"), 28 criteria, not built yet. Plan: test-writer locks tests; slice 1 Schema ‖ slice 3 (mail links, kanban default Alles, tests per kid); then slice 2 (per-kid week, Kalender/Overzicht occurrences + holiday tints).
- HC-29 slice 5 (Loui's week + wall setup) must come after HC-28 slice 2. HC-29 keeps HC-28's Taken default "Alles".

## Open
- Dan: approve HC-29 (10 open questions with defaults in the PRD; Q7 offline storage of kids' school info needs an explicit yes, default = store nothing).
- Dan: Cloudflare Access session duration → 1 month.
- Tests get 1 practise card; GOAL says 2–3 practise moments: check triage/plan logic.
- TD-035, TD-036. TD-010/012/021 touch HC-29 slice 5 (noted, not absorbed).

## Watch out
- PRD gate: no HC-29 code before Dan's explicit ok. Pushing main needs Dan's explicit ok each time.
- Local demo: `npm run dev`, then "Demo-account (alleen lokaal)"; in-memory DB reseeds on restart.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
