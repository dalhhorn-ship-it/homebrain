# Mission report: hc-phase1b

Verdict: done with parked items (1).

Go words recorded in the mission file (check them against the chat; the agent wrote them): "go, with the school dates"

Mission: Parent OS Phase 1 part 2 (milestone M1, branch `mission/hc-phase1b`).

## Shipped

- [x] HC-1 Walking skeleton: empty app on preview URL, CI green, test command (S) #foundation (maps to SET-3) (docs/specs/hc-phase1-foundation.md)
- [x] HC-2 Threat model, L3: mail ingest, prompt injection, OAuth scopes, kids' data (S) #security (after: HC-1) (docs/decisions/0003-threat-model.md)
- [x] HC-3 Data foundation: Dates, Cards, summaries, review queue schema, kids and group mapping (M) #foundation (after: HC-1) (docs/specs/hc-phase1-foundation.md)
- [x] HC-4 Google sign-in for the two parents, allowlist (S) (after: HC-1) (docs/specs/hc-phase1-foundation.md)
- [x] HC-5 Yearly import: school holidays (north), national holidays, school year calendar (M) (after: HC-3) (docs/specs/hc-phase1-holidays.md)
- [x]  HC-5b Real school calendar: Ter Cleeff 2026-27 holidays and study days from Dan's file (S) (after: HC-5) (docs/specs/hc-phase1b-school-dates.md)
- [x] HC-6 Daily triage on Klassenbrief 4: anonymised fixtures, injection fixture, Dates/Cards/summaries out (L) (after: HC-3, HC-2) (docs/specs/hc-phase1-triage.md)
- [x] HC-7 Forwarded batch of ~40 emails triaged as first data (M) (after: HC-6) (docs/specs/hc-phase1-triage.md)
- [x] HC-8 Review queue: approve, edit, reject low-confidence items (M) (after: HC-6) (docs/specs/hc-phase1-review-runs.md)
- [x]  HC-8b Run reports: every automation run writes what it read, made, skipped, sent on, cost and errors; shown under Meer → Automatisering and in the digest (S) (after: HC-6) (docs/specs/hc-phase1-review-runs.md)
- [x] HC-9 Responsive app shell (phone, tablet, laptop): Overzicht, Kalender, Toetsen, Taken, Meer (L) (after: HC-4, HC-3) (docs/specs/hc-phase1-app.md)
- [x] HC-10 + Plan: add a date, task or note by hand (S) (after: HC-9) (docs/specs/hc-phase1-app.md)
- [x] HC-11 Invites to Family calendar (master) and both personal Gmail calendars (M) (after: HC-8) (docs/specs/hc-phase1-invites.md)
- [x] HC-12 Invites to Dan's work calendar (S) (after: HC-11) (docs/specs/hc-phase1b-invites.md)
- [x] HC-13 Sunday digest email (S) (after: HC-9) (docs/specs/hc-phase1-digest.md)
- [x] HC-14 Loui's printable week (S) (after: HC-9) (docs/specs/hc-phase1b-loui.md)
- [x] HC-15 Wall mode (S) (after: HC-9) (docs/specs/hc-phase1b-loui.md)
- [x] HC-19 Rebrand product text in app, digest and invites to Parent OS (S) (docs/specs/hc-phase1b-rebrand.md)
- [x] HC-16 Security audit and deploy checklist before release (M) #security (after: HC-12, HC-15) (docs/specs/hc-phase1b-release.md)

Feature list (PM's choice, cap 5): `hc-phase1-foundation`, `hc-phase1-holidays`, `hc-phase1b-school-dates`, `hc-phase1-triage`, `hc-phase1-review-runs`, `hc-phase1-app`, `hc-phase1-invites`, `hc-phase1b-invites`, `hc-phase1-digest`, `hc-phase1b-loui`, `hc-phase1b-rebrand`, `hc-phase1b-release`

## Assumptions

- None recorded.

## Parked

- HC-20: Dan wants Claude connectors (Gmail, Calendar, Drive) instead of an OAuth client; needs a new PRD + ADR and a new mission go

## Cost

- session `605f0491-3dea-5a6a-a9ae-24e0f8e72e08`: $35.09
- Total: $35.09 of the $150.00 cap (estimate from the transcript, not a bill).
- Continuations: 25 of 60.

## Time

- Start: 2026-11-29T12:37:16Z
- End: 2026-11-29T13:47:49Z
- Hours: 1.2 of the 10.0 cap.

## Gate verdicts

No gate runs recorded since the start (metrics/gate.local.jsonl is local to the machine).

## For Dan: before go-live
- Decide HC-20: Claude connectors (Calendar, Gmail, Drive) for invites, the digest and input files, plus parent sign-in without a Google OAuth client (e.g. Cloudflare Access). Needs a PRD + ADR and a new go. Until then, deploy with `PAUSED=invites,digest` (docs/DEPLOY-CHECKLIST.md).
- Connect the Cloudflare Git integration at the first deploy (account exists).
- Confirm the Gmail connector is attached to the scheduled triage task.
- 2027-28 holiday dates are still unverified (2026-27 now matches Ter Cleeff's list).
- Open questions: wall page title "Wandscherm" vs "Parent OS"; work-calendar holiday title "Vrij: schoolvakantie".
- karen + jenny: claims hold; gaps logged as TD-021 (untested criteria) and TD-022 (dev server shows only demo data). "Busy" work events need a producer for the "Wie gaat er?" card (TD-008).
