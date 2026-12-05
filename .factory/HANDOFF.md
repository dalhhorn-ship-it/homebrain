# Handoff — 2026-12-05 — HC-57..61 on main (5acb3d4), deploy watching

## Task
Dan (2026-12-05): Loui's Day a Week School dates in a different colour replacing his school + listed in Schema; phone Overzicht as cockpit; hamburger in top bar; Mijn week vertical on phone; remove "Markeer als goedgekeurd"; swipe to delete/done.

## State
- PRD approved: docs/specs/mobile-cockpit-dws.md (answers: Tuesdays only, 08:45-14:45, mail dates swipe-deletable yes, Klaar swipe tasks only, hide range switcher on phone Overzicht; teal taken as approved). Design: docs/design/mobile-cockpit/design.md.
- HC-57 built: 1750373 (+e9f08e6 baseline/doc split, fdf8412 tests). check.sh ok, 802 acceptance passing. HC-59 built b327b49 (+cbff26d tests, teal chip CSS fix); migration 0031 rebuilds dates for kind dws (DEPLOY-CHECKLIST: bookmark first); data via job dws-import (15-min cron). HC-58 built (phone-week.tsx) + CSS fix (developer's UI passed tests but looked broken: always screenshot at 360px). HC-60 built 60942ed (OverviewPhone.tsx; screenshot ok); 8 old phone-Overzicht tests (HC-24 c11, connection c47/48, overzicht-nieuws c39, c42-45) being retargeted/retired by test-writer -> then baseline + check.sh. HC-61 [~].
- HC-57 tests admitted without second reading (reference null). HC-35 hamburger-text tests retargeted to the heading (tests/acceptance/mobile-cockpit-dws/contradicted-tests.json).
- Branch claude/focused-carson-21g3rg (= origin/main 248f13f + docs), uncommitted: none.

## Next steps
1. Confirm deploy of 5acb3d4 live (deploy-watcher); then check live D1: 19 rows kind='dws' after the 15-min cron (job dws-import).
2. Migration 0031 applied live 2026-12-05 by Dan (first try failed on FK, fixed 0d? see git log; restore point 07:22:42Z).
3. Optional: reviewer pass; second reading never ran for mobile-cockpit-dws tests. Dan to try swipe on his phone (TD-063/064).

## Watch out
- Local UI: `npm run dev` then http://localhost:8787/auth/dev-login (demo seed). Phone screenshots script: scratchpad shots2.js (may be gone).
- Delivery trigger still DISABLED since 2026-12-03 holiday-invite incident (fix 248f13f on main); DWS must be quiet (no attendees) like holidays.
- Open for Dan from before: parent B, TD-013, delete GOOGLE_*/ADAPTERS secrets, "Systeem" label, 12 KB9/10 review items.
- Dan: plain Dutch, one recommendation, commands start with `cd <folder> &&` or work from any folder.
