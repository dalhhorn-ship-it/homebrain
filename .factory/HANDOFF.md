# Handoff — 2026-12-05 — HC-57..61 + review fixes live (main fc4f1c1); 2 fixes wait for Dan

## Task
Dan (2026-12-05): Loui's Day a Week School dates in a different colour replacing his school + listed in Schema; phone Overzicht as cockpit; hamburger in top bar; Mijn week vertical on phone; remove "Markeer als goedgekeurd"; swipe to delete/done.

## State
- PRD approved: docs/specs/mobile-cockpit-dws.md (answers: Tuesdays only, 08:45-14:45, mail dates swipe-deletable yes, Klaar swipe tasks only, hide range switcher on phone Overzicht; teal taken as approved). Design: docs/design/mobile-cockpit/design.md.
- HC-57 built: 1750373 (+e9f08e6 baseline/doc split, fdf8412 tests). check.sh ok, 802 acceptance passing. HC-59 built b327b49 (+cbff26d tests, teal chip CSS fix); migration 0031 rebuilds dates for kind dws (DEPLOY-CHECKLIST: bookmark first); data via job dws-import (15-min cron). HC-58 built (phone-week.tsx) + CSS fix (developer's UI passed tests but looked broken: always screenshot at 360px). HC-60 built 60942ed (OverviewPhone.tsx; screenshot ok); 8 old phone-Overzicht tests (HC-24 c11, connection c47/48, overzicht-nieuws c39, c42-45) being retargeted/retired by test-writer -> then baseline + check.sh. HC-61 [~].
- HC-57 tests admitted without second reading (reference null). HC-35 hamburger-text tests retargeted to the heading (tests/acceptance/mobile-cockpit-dws/contradicted-tests.json).
- Branch claude/focused-carson-21g3rg (= origin/main 248f13f + docs), uncommitted: none.

## Next steps
1. Waiting on Dan: (a) push menu fix 3e13c59 (all 9 menu rows, Meer/Instellingen) to main; (b) approve amending HC-40 c15 (docs/specs/wallboard-both-kids.md: parent app Mijn week read-only) so parents can tick tasks in phone Mijn week (built 570de90 + 0a? see git log; check.sh fails only on wallboard-both-kids mijn-week.ui c15 regression). On yes: amend PRD, test-writer retires/replaces c15, check.sh, push main (pushing main needs Dan's explicit ok each time).
2. Live verified: 19 DWS rows (job dws-import 09:30Z), review ab5c201 (Review: ship).
3. Dan to try swipe on phone (TD-063/064). Second reading never ran for mobile-cockpit-dws tests.

## Watch out
- Local UI: `npm run dev` then http://localhost:8787/auth/dev-login (demo seed). Phone screenshots script: scratchpad shots2.js (may be gone).
- Delivery trigger still DISABLED since 2026-12-03 holiday-invite incident (fix 248f13f on main); DWS must be quiet (no attendees) like holidays.
- Open for Dan from before: parent B, TD-013, delete GOOGLE_*/ADAPTERS secrets, "Systeem" label, 12 KB9/10 review items.
- Dan: plain Dutch, one recommendation, commands start with `cd <folder> &&` or work from any folder.

<!-- auto-snapshot:start -->
## Auto snapshot before compaction (2026-12-05 14:19 UTC, auto)
- Branch: claude/focused-carson-21g3rg @ c6d7228
- Uncommitted: none
- In progress/blocked (BACKLOG): HC-56 Triage reads attachments (PDF, images, Word) safely; SQL injection hardening (M) (docs/specs/triage-attachments.md); HC-62 Instellingen as a real screen: own menu entry/gear, six sections, auto-save; matrix as cards on phone (M) (docs/specs/settings-screen.md) built 2026-12-05; open: locked c10 counts the two enabled Ouders switches among the 32 matrix switches (see report), so not ticked; LP-1 Landing page as its own deploy (landing/, own Workers project + KV waitlist, fast track L1): Parent OS as a second brain that runs the household, with a "choose what lands in your calendar" demo (docs/specs/landing-page.md) (M); LP-2 Landing hero visual "Noise in, calm out": animated second-brain picture in the hero, NL and EN, whole site dark only, self-hosted fonts (docs/specs/landing-hero-visual.md) (M)
- Last commits: c6d7228 HC-62: Instellingen as its own screen (six sections, gear/menu entry, phone matrix cards) | b0995dc Acceptance tests for settings-screen (HC-62): 22 tests, 16 criteria | 22be005 docs: regenerate index
<!-- auto-snapshot:end -->
