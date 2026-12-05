# Handoff — 2026-12-05 — HC-57, HC-59, HC-58 done; next HC-60

## Task
Dan (2026-12-05): Loui's Day a Week School dates in a different colour replacing his school + listed in Schema; phone Overzicht as cockpit; hamburger in top bar; Mijn week vertical on phone; remove "Markeer als goedgekeurd"; swipe to delete/done.

## State
- PRD approved: docs/specs/mobile-cockpit-dws.md (answers: Tuesdays only, 08:45-14:45, mail dates swipe-deletable yes, Klaar swipe tasks only, hide range switcher on phone Overzicht; teal taken as approved). Design: docs/design/mobile-cockpit/design.md.
- HC-57 built: 1750373 (+e9f08e6 baseline/doc split, fdf8412 tests). check.sh ok, 802 acceptance passing. HC-59 built b327b49 (+cbff26d tests, teal chip CSS fix); migration 0031 rebuilds dates for kind dws (DEPLOY-CHECKLIST: bookmark first); data via job dws-import (15-min cron). HC-58 built (phone-week.tsx) + CSS fix (developer's UI passed tests but looked broken: always screenshot at 360px). HC-60 [~], HC-61 [ ]. check.sh ok.
- HC-57 tests admitted without second reading (reference null). HC-35 hamburger-text tests retargeted to the heading (tests/acceptance/mobile-cockpit-dws/contradicted-tests.json).
- Branch claude/focused-carson-21g3rg (= origin/main 248f13f + docs), uncommitted: none.

## Next steps
1. HC-60: test-writer for PRD criteria 14-19 (only admitted tests in the suite, else gate fails test-not-admitted), then developer (design: docs/design/mobile-cockpit/design.md A). After build: `python3 scripts/acceptance.py baseline`, commit, then check.sh.
2. Then HC-61 (61b needs Date soft-delete route; HC-53 spec item 5/crit 9 reversed — amend docs/specs/bso-approval-in-agenda.md).
3. 3 'missing' admitted ids (HC-47 c12, HC-56 c7/c8) are pre-existing; leave.
4. Never push to main without Dan's ok; DoD: `python3 scripts/metrics.py test`, `bash scripts/check.sh`.

## Watch out
- Local UI: `npm run dev` then http://localhost:8787/auth/dev-login (demo seed). Phone screenshots script: scratchpad shots2.js (may be gone).
- Delivery trigger still DISABLED since 2026-12-03 holiday-invite incident (fix 248f13f on main); DWS must be quiet (no attendees) like holidays.
- Open for Dan from before: parent B, TD-013, delete GOOGLE_*/ADAPTERS secrets, "Systeem" label, 12 KB9/10 review items.
- Dan: plain Dutch, one recommendation, commands start with `cd <folder> &&` or work from any folder.
