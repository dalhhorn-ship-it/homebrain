# Handoff — 2026-11-29 ~22:10 — mission ipad-kanban (overnight, autonomous)

## Task
Mission `ipad-kanban` (docs/missions/ipad-kanban.md, go by Dan; caps $50 / 10h / 40 cont.). M4 in docs/BACKLOG.md. Never stop to ask; log assumptions; never push/merge main. Branch claude/dazzling-pasteur-5i1cby.

## Done
- PRDs docs/specs/ipad-kanban-{layout,board,agenda-cards,mail-data}.md; locked acceptance tests tests/acceptance/ipad-kanban-* (a1a94c7; reference null, no second reading).
- HC-24 layout merged + ticked (shell in src/ui/App.tsx, chrome.tsx, search.ts, range.ts, public/app.css). Acceptance 13/13.
- HC-25 API merged (migration 0018 cards.position, PATCH/POST /views/cards, GET /views/tasks; ADR 0013). board.api 5/5.
- HC-27 import tool merged (src/features/triage/import.ts, scripts/mail-import.ts, anonymised fixture, demo seed). Real payload (55 mails, gitignored .local/mail-import/) → import.sql (166 INSERT OR IGNORE). Applied to LIVE D1: part0 by me (2 run_reports + 42 processed_mail); parts 1–3 by a background agent (check counts: expect dates 5, cards 2, summaries 47, summary_links 7, source_links 54, review_items 2, processed_mail 47 new).
- TD-034: check.sh DocBudget (docs/INDEX.md > 3000 tokens) was already failing before the mission.

## Running (background, worktrees)
- HC-25 kanban UI developer; HC-26 agenda cards developer. Merge each into the branch, resolve app.css / TECH-DEBT conflicts, run tests + acceptance, tick.

## Next
1. After parts applied: verify counts, tick HC-27, log in decision log.
2. Merge HC-25 UI + HC-26; reviewer on the whole diff; ui-comprehensive-tester screenshots (iPad landscape/portrait, phone) via dev server with demo seed.
3. karen + jenny; morning report docs/missions/ipad-kanban-report.md (Dutch summary for Dan: what's built, live data loaded, Dan must merge to main for UI; 1101 still open).

## Watch out
- Spend was ~$18 at 0.6h; keep agents lean.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
