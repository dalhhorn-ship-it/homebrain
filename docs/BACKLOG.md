# Backlog

> Milestones and work items; the dashboard reads this file. Seeded by `choose-path`, ticked off as part of every task's definition of done.

Format: one `## Milestone: <name>` heading per milestone (optional `(target: YYYY-MM-DD)`), then items:
`- [ ]` todo · `- [~]` in progress · `- [x]` done · `- [!]` blocked · `- [-]` dropped. Optional `(S|M|L)` size and `#tags`. Optional item ID right after the checkbox (`ABC-n`, e.g. `- [ ] OBS-1 Title`); commits then carry a `Refs: ABC-n` trailer so the Traceability tab can link them.
Optional markers: `(release: vX.Y)` on an item or milestone heading (planned release, Releases view) and `(after: ABC-n)` on an item (Gantt dependency); the dashboard strips them from titles.
Roadmap tab: item order here is the proposed sequence (numbered 1..N across both lanes); an optional `> Sequence: <why>` line under a milestone heading explains it, and a `docs/specs/<slug>.md` link on an item shows its PRD status. Tag technical work `#foundation` (or `#arch`, `#infra`, `#runway`, `#debt`, `#quality`, `#ci`, `#security`, `#process`) to put it in the technical-foundation lane; everything else counts as user value.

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
- [!] HC-20 Real Google wiring (sign-in, calendar invites, digest send): stand-in adapters only so far (M) parked: Dan wants Claude connectors (Gmail, Calendar, Drive) instead of an OAuth client; needs a new PRD + ADR and a new mission go
- [x] HC-21 Merge gate reads review and acceptance trailers from the whole commit message (S) #tooling (docs/specs/gate-trailer-parsing.md)

## Milestone: M2 — After Phase 1
- [ ] HC-17 Push notifications: owner only, due within 24h, quiet hours, iPhone home-screen onboarding (M)
- [ ] HC-18 Partner's work calendar invites, if wanted (S)
- [ ] HC-22 Per-parent calendar categories: each parent picks which event types land in their calendar (e.g. tests) — PRD to write (M). Today: a fixed list `CALENDAR_KINDS = study_day, holiday, birthday, event` decides (src/features/invites/domain/targets.ts:28, used by isCalendarLevel at :29 and familyTarget at :47); test, deadline, other never reach the calendar; DATE_KINDS at src/core/model.ts:6.

## Milestone: M3 — Landing page
> Sequence: LP-1 is a separate fast-track deploy (landing/, own Cloudflare Workers project), independent of the app.

- [~] LP-1 Landing page as its own deploy (landing/, own Workers project + KV waitlist, fast track L1): Parent OS as a second brain that runs the household, with a "choose what lands in your calendar" demo (docs/specs/landing-page.md) (M)
- [~] LP-2 Landing hero visual "Noise in, calm out": animated second-brain picture in the hero, NL and EN, whole site dark only, self-hosted fonts (docs/specs/landing-hero-visual.md) (M)
