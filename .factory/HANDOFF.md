# Handoff — 2026-12-05 — HC-57 done; next HC-59 (DWS)

## Task
Dan (2026-12-05): Loui's Day a Week School dates in a different colour replacing his school + listed in Schema; phone Overzicht as cockpit; hamburger in top bar; Mijn week vertical on phone; remove "Markeer als goedgekeurd"; swipe to delete/done.

## State
- PRD approved: docs/specs/mobile-cockpit-dws.md (answers: Tuesdays only, 08:45-14:45, mail dates swipe-deletable yes, Klaar swipe tasks only, hide range switcher on phone Overzicht; teal taken as approved). Design: docs/design/mobile-cockpit/design.md.
- HC-57 built: 1750373 (+e9f08e6 baseline/doc split, fdf8412 tests). check.sh ok, 802 acceptance passing. HC-59 [~], HC-58/60/61 [ ].
- HC-57 tests admitted without second reading (reference null). HC-35 hamburger-text tests retargeted to the heading (tests/acceptance/mobile-cockpit-dws/contradicted-tests.json).
- Branch claude/focused-carson-21g3rg (= origin/main 248f13f + docs), uncommitted: none.

## Next steps
1. HC-59: test-writer for PRD criteria 8-13 (only admitted tests in the suite, else gate fails test-not-admitted), then developer (design: docs/design/mobile-cockpit/design-de.md E). After build: `python3 scripts/acceptance.py baseline`, commit, then check.sh.
2. Then HC-59 (DWS; Dan's priority value), HC-58, HC-60, HC-61 (61b needs Date soft-delete route; HC-53 spec item 5/crit 9 reversed — amend docs/specs/bso-approval-in-agenda.md).
3. HC-59 migration: take next free number from origin/main at commit time (last 0030).
4. Never push to main without Dan's ok; DoD: `python3 scripts/metrics.py test`, `bash scripts/check.sh`.

## Watch out
- Local UI: `npm run dev` then http://localhost:8787/auth/dev-login (demo seed). Phone screenshots script: scratchpad shots2.js (may be gone).
- Delivery trigger still DISABLED since 2026-12-03 holiday-invite incident (fix 248f13f on main); DWS must be quiet (no attendees) like holidays.
- Open for Dan from before: parent B, TD-013, delete GOOGLE_*/ADAPTERS secrets, "Systeem" label, 12 KB9/10 review items.
- Dan: plain Dutch, one recommendation, commands start with `cd <folder> &&` or work from any folder.
