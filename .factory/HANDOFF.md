# Handoff — 2026-12-05 — HC-62 Instellingen done on branch, waits for Dan's ok to go to main

## Task
Dan: "Ik mis een goed settings screen" + "review settings menu met ui ux agents en verbeter" → HC-62 (PRD docs/specs/settings-screen.md, approved). Earlier today: HC-57..61 live, HC-63 (tick tasks in phone Mijn week) on main 7073eb8.

## State
- Branch claude/focused-carson-21g3rg @ 40e76ff pushed; ahead of origin/main: c6d7228 build, d3c5285 c10 scoped to matrix switches, 021bdf5/585d7db baseline + backlog [x], 99247fb review (Review: ship), 40e76ff TD-065.
- check.sh ok (660 passed), acceptance 901/901 (3 known missing). Screenshots phone/iPad looked good.
- Main has b0995dc (HC-62 locked tests) already; build itself not on main.

## Next steps
1. Ask Dan: "Mag Instellingen (HC-62) live?" On explicit yes: fast-forward main to branch, push, deploy-watcher in background.
2. Dan: cancel stuck copilothome build in Cloudflare dashboard, retry homebrain build (7073eb8/b0995dc not live yet). Then verify build for latest main sha.
3. Optional: Dan tries swipe on phone (TD-063/064). Second reading never ran for mobile-cockpit-dws and settings-screen tests.
4. Answered Dan: screenshots of new appointments → email them (HC-56 triage reads images daily 06:24); in-app photo upload later as own PRD.

## Watch out
- Pushing main needs Dan's explicit ok each time (classifier denies otherwise).
- Local UI: `npm run dev` then http://localhost:8787/auth/dev-login. Always screenshot UI at 360/390 px.
- Delivery trigger still DISABLED since 2026-12-03 holiday-invite incident.
- Dan: plain Dutch, one recommendation, commands start with `cd ~ &&` or work from any folder.
