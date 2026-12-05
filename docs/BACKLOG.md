# Backlog

> Milestones and work items; the dashboard reads this file. Seeded by `choose-path`, ticked off as part of every task's definition of done.

Format: `## Milestone: <name> (target: YYYY-MM-DD)`, then `- [ ]` todo, `[~]` doing, `[x]` done, `[!]` blocked, `[-]` dropped, an ID (`HC-n`, commits carry `Refs: HC-n`), optional `(S|M|L)`, `#tags` (`#foundation`, `#security` … go to the foundation lane), `(after: ID)`, `(release: vX.Y)`, a `docs/specs/<slug>.md` link. Item order is the proposed sequence; `> Sequence:` says why.

## Milestone: M0 — Project set up (target: )
- [x] SET-1 Goal agreed (docs/GOAL.md) #process
- [x] SET-2 Operating model chosen (docs/OPERATING-MODEL.md) #process
- [ ] SET-3 Test command and CI green (S) #quality

## Milestone: M1 — Phase 1: quiet family copilot live (target: 2026-12-18)
> Sequence: walking skeleton and threat model first (deploy path and mail/injection risks are the biggest unknowns); then data model and login; triage is the riskiest value slice so it comes before the UI, fed by anonymised fixtures; the app shell then shows real data; calendar OAuth (3 calendars) next; digest, print and wall are cheap read-only views on the same data; audit gates release. Push notifications (P1) are moved to M2: they need a PWA/permission stack and are not in the First milestone.
- [x] HC-1 Walking skeleton: empty app on preview URL, CI green, test command (S) #foundation (maps to SET-3) (docs/specs/hc-phase1-foundation.md)
- [x] HC-2 Threat model, L3: mail ingest, prompt injection, OAuth scopes, kids' data (S) #security (after: HC-1) (docs/decisions/0003-threat-model.md)
- [x] HC-3 Data foundation: Dates, Cards, summaries, review queue schema, kids and group mapping (M) #foundation (after: HC-1) (docs/specs/hc-phase1-foundation.md)
- [x] HC-4 Google sign-in for the two parents, allowlist (S) (after: HC-1) (docs/specs/hc-phase1-foundation.md)
- [x] HC-5 Yearly import: school holidays (north), national holidays, school year calendar (M) (after: HC-3) (docs/specs/hc-phase1-holidays.md)
- [x] HC-5b Real school calendar: Ter Cleeff 2026-27 holidays and study days from Dan's file (S) (after: HC-5) (docs/specs/hc-phase1b-school-dates.md)
- [x] HC-6 Daily triage on Klassenbrief 4: anonymised fixtures, injection fixture, Dates/Cards/summaries out (L) (after: HC-3, HC-2) (docs/specs/hc-phase1-triage.md)
- [x] HC-7 Forwarded batch of ~40 emails triaged as first data (M) (after: HC-6) (docs/specs/hc-phase1-triage.md)
- [x] HC-8 Review queue: approve, edit, reject low-confidence items (M) (after: HC-6) (docs/specs/hc-phase1-review-runs.md)
- [x] HC-8b Run reports: every automation run writes what it read, made, skipped, sent on, cost and errors; shown under Meer → Automatisering and in the digest (S) (after: HC-6) (docs/specs/hc-phase1-review-runs.md)
- [x] HC-9 Responsive app shell (phone, tablet, laptop): Overzicht, Kalender, Toetsen, Taken, Meer (L) (after: HC-4, HC-3) (docs/specs/hc-phase1-app.md)
- [x] HC-10 + Plan: add a date, task or note by hand (S) (after: HC-9) (docs/specs/hc-phase1-app.md)
- [x] HC-11 Invites to Family calendar (master) and both personal Gmail calendars (M) (after: HC-8) (docs/specs/hc-phase1-invites.md)
- [x] HC-12 Invites to Dan's work calendar (S) (after: HC-11) (docs/specs/hc-phase1b-invites.md)
- [x] HC-13 Sunday digest email (S) (after: HC-9) (docs/specs/hc-phase1-digest.md)
- [x] HC-14 Loui's printable week (S) (after: HC-9) (docs/specs/hc-phase1b-loui.md)
- [x] HC-15 Wall mode (S) (after: HC-9) (docs/specs/hc-phase1b-loui.md)
- [x] HC-19 Rebrand product text in app, digest and invites to Parent OS (S) (docs/specs/hc-phase1b-rebrand.md)
- [x] HC-16 Security audit and deploy checklist before release (M) #security (after: HC-12, HC-15) (docs/specs/hc-phase1b-release.md)
- [x] HC-20a Real delivery via Claude connectors: app outbox + separate delivery run for calendar invites and digest, dry-run first (L) (docs/specs/hc-connectors-delivery.md)
- [x] HC-20b Parent sign-in via Cloudflare Access, fail closed (S) (after: HC-20a) (docs/specs/hc-connectors-access.md)
- [x] HC-20c Drive "Parent OS input" folder read-only into the review queue (S) (after: HC-20a) (docs/specs/hc-connectors-drive.md)
- [x] HC-21 Merge gate reads review and acceptance trailers from the whole commit message (S) #tooling (docs/specs/gate-trailer-parsing.md)
- [x] HC-22 Morning schedule: digest Sunday 07:00, triage 06:30, delivery 07:15 (S) (docs/specs/morning-schedule.md)

## Milestone: M2 — After Phase 1
- [ ] HC-17 Push notifications: owner only, due within 24h, quiet hours, iPhone home-screen onboarding (M)
- [ ] HC-18 Partner's work calendar invites, if wanted (S)
- [x] HC-23 (slices 1-2 built; personal targets pending) Per-parent calendar categories: each parent picks which event types land in their calendar (e.g. tests) — PRD: [docs/specs/calendar-kind-settings.md](specs/calendar-kind-settings.md) (M).

## Milestone: M4 — iPad layout and kanban (mission ipad-kanban)
> Sequence: layout shell first (every tab sits in it), then the kanban (needs task column/order), agenda cards on the new Overview, mail data last so the screens show it.
- [x] HC-24 iPad layout: top bar + sub-bar, viewport-locked panes, Overview 60/40 split, School News drawer (L) (docs/specs/ipad-kanban-layout.md)
- [x] HC-25 Kanban board in Taken: columns, inspector drawer, drag, inline create (L) (after: HC-24) (docs/specs/ipad-kanban-board.md)
- [x] HC-26 Better agenda cards (S) (after: HC-24) (docs/specs/ipad-kanban-agenda-cards.md)
- [x] HC-27 First data from the school mail into the live database, add-only (M; applied to live D1 2026-11-29) (docs/specs/ipad-kanban-mail-data.md)

## Milestone: M5 — Calendar and sources (target: 2026-12-18)
> Sequence: mail-link spike first (riskiest: can triage get the RFC Message-ID), then holiday tint (cheap, visible), then recurring activities, then link UI everywhere.

- [x] HC-28 Calendar + Loui: holiday tint, Schema (weekly appointments per kid, table+API+screen), Loui's week (7 days, School, practise moments, printable), "Open mail" links (L, 3 slices) (docs/specs/calendar-recurring-maillinks.md)

- [x] HC-29 Quick plan modal: grid + Meer opties, inline field validation, instant Dutch smart-input parsing (M, 3 slices) (docs/specs/quick-plan-modal.md)

- [x] HC-30 Sunday digest email in the app's design: shared tokens, email-safe HTML cards, Schoolnieuws cap, htmlBody + plain-text send (M, 3 slices) (docs/specs/digest-email-design.md)

- [x] HC-31 Uitjes: show Dan's weekly brief (Drive Key docs/uitjes.md) in Meer → Uitjes, safe Markdown with clickable event links; ingested by the daily run (M) (docs/specs/uitjes-ideas.md)

- [x] HC-32 Social Schools klassenbrief card: "Klassenbrief in Drive-map zetten" with Dan as owner, server-controlled (S) (docs/specs/socialschools-drive-card.md)

## Milestone: M6 — Phone act paths (target: 2026-12-18)
> Sequence: quick fixes first (two reproducible defects), then forms, then Taken on a phone (slices 1-3 are the minimum before 19 Dec), then Controleren with context, Loui's week and wall setup (after HC-28 slice 2), then read-side polish, connection handling and Kalender last.

- [x] HC-33 Phone act paths, UX review 2026-11-30 items 1-11 in 8 slices: quick fixes, phone forms, Taken on a phone, Controleren with context, Loui's week and wall setup, Overzicht + Schoolnieuws, poor connection, Kalender + touch targets + wording (L) — all 8 slices built and merged 2026-12-01 (criteria 1-66; shortcuts TD-044, TD-054..TD-056) (docs/specs/mobile-ux-act-paths.md)
- [x] HC-34 Toets date as a subtitle on every linked task card: "Toets: di 8 dec" in Bord, Lijst and Overzicht (S) (docs/specs/kanban-toets-subtitle.md)
- [x] HC-35 Top tabs Schema (full Mon-Sun week, School seeded), Schoolnieuws and Things to do (source link, "+ Agenda" via Plan sheet); phone hamburger menu; 3 slices, order 2, 1, 3 (M+S+M) (docs/specs/top-tabs-schema-nieuws-things.md)
- [x] HC-36 Three practice cards per test by default (10, 5, 1 days before; squeezed when the test is near), from triage and the Plan sheet; open system cards move with a confirmed moved test; one-off top-up of existing future tests only at Dan's yes (M) (docs/specs/toets-three-practice.md)
- [x] HC-37 Wallboard "Mijn week": week columns + max 7 week tasks with tick-off on the wall (kid switch, ADR first), A4 print for parents, Saturday mail to Dan (L) (docs/specs/wallboard-my-week.md)
- [x] HC-38 Instellingen: one matrix of switches per kind of item x channel (Agenda + uitnodiging, Wandscherm, Weekmail), defaults equal to today, replaces the HC-23 screen; after HC-37 (M) (docs/specs/settings-channel-toggles.md)
- [x] HC-39 Four small UI fixes Dan asked for 2026-11-30 (S, bugfix, PRD-exempt); outcome in git log
- [x] HC-40 Wall "Allebei" on the tablet + one Meer section "Mijn week" replacing Week van Loui/Edial and Wandscherm (kid filter, wall link, one-page A4 print) (M) (docs/specs/wallboard-both-kids.md)
- [x] HC-41 check.sh reuses the template self-test result when inputs are unchanged (S) (docs/specs/fast-check-and-debt-decisions.md)
- [x] HC-42 Split the generated docs index under the doc budget, TD-039 (S) (docs/specs/fast-check-and-debt-decisions.md)
- [x] HC-43 Untick returns a card to its previous column; wall tag colours; a11y of not-applicable cell, TD-049/TD-050 (S) (docs/specs/fast-check-and-debt-decisions.md)
- [ ] HC-44 Delivery run without work invites for now: `calendars.work` and `workAttendee` optional (null), family items and parent mail deliver, work items skipped, not queued (S) (docs/specs/delivery-without-work-invites.md)
- [ ] HC-45 "+N meer" cue on wall and print when a day cell has more than 7 blocks or the task panel overflows at 1024x768, HC-40 leftover, TD-051 (S) (docs/specs/wall-more-cue.md)
- [x] HC-47 Accept a holiday/study day for "Alle kinderen" (S) (docs/specs/parents-in-settings-and-holiday-kids.md)
- [x] HC-46 Parents in Settings: max 2, active toggle, delivery only to active parents; sign-in stays in env (M) (docs/specs/parents-in-settings-and-holiday-kids.md)
- [x] HC-49 Mijn week print: page margins and full-height sheet (S) (docs/specs/mijn-week-tab-print-margins-theme.md)
- [x] HC-50 Theme choice Systeem/Licht/Donker in Meer > Instellingen (M) (docs/specs/mijn-week-tab-print-margins-theme.md)
- [x] HC-54 Triage: "groep 6" resolves to the single known 6x group (S) (docs/specs/triage-near-duplicates.md)
- [x] HC-55 Triage: near-duplicate dates/tests go to Controleren as "samenvoegen of apart houden?" (M) (docs/specs/triage-near-duplicates.md)
- [~] HC-56 Triage reads attachments (PDF, images, Word) safely; SQL injection hardening (M) (docs/specs/triage-attachments.md)
- [x] HC-48 Mijn week as a top tab (S) (docs/specs/mijn-week-tab-print-margins-theme.md)
- [x] HC-51 Kanban column in the channel matrix (S) (docs/specs/settings-kanban-channel.md)
- [x] HC-53 BSO approval by mail shows "✓ Goedgekeurd" in the agenda: triage `change` action `approved`, match on title or date+kid+bso/opvang, manual "Markeer als goedgekeurd" (S) (docs/specs/bso-approval-in-agenda.md)
- [x] HC-52 Toetsen tab: deadlines only (S) (docs/specs/toetsen-deadlines-only.md)
- [x] HC-57 Phone: remove manual approval button, hamburger in the top bar (S) (docs/specs/mobile-cockpit-dws.md)
- [ ] HC-58 Mijn week vertical day list on phone (M) (docs/specs/mobile-cockpit-dws.md)
- [~] HC-59 Day a Week School for Loui: 19 Tuesdays 2027 08:45-14:45, teal, replaces School, Schema list (M) (docs/specs/mobile-cockpit-dws.md)
- [ ] HC-60 Overzicht cockpit on phone (L) (docs/specs/mobile-cockpit-dws.md)
- [ ] HC-61 Swipe: Verwijderen (soft delete, undo) and Klaar on phone (L) (docs/specs/mobile-cockpit-dws.md)

## Milestone: M3 — Landing page
> Sequence: LP-1 is a separate fast-track deploy (landing/, own Cloudflare Workers project), independent of the app.

- [~] LP-1 Landing page as its own deploy (landing/, own Workers project + KV waitlist, fast track L1): Parent OS as a second brain that runs the household, with a "choose what lands in your calendar" demo (docs/specs/landing-page.md) (M)
- [~] LP-2 Landing hero visual "Noise in, calm out": animated second-brain picture in the hero, NL and EN, whole site dark only, self-hosted fonts (docs/specs/landing-hero-visual.md) (M)
