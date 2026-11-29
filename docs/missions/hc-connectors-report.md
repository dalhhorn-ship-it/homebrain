# Mission report: hc-connectors

Verdict: stopped by the user (status stopped).

Go words recorded in the mission file (check them against the chat; the agent wrote them): "go"

Mission: Real delivery via Claude connectors (HC-20) (milestone M1, branch `mission/hc-connectors`).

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
- [x]  HC-20a Real delivery via Claude connectors: app outbox + separate delivery run for calendar invites and digest, dry-run first (L) (docs/specs/hc-connectors-delivery.md)
- [x]  HC-20b Parent sign-in via Cloudflare Access, fail closed (S) (after: HC-20a) (docs/specs/hc-connectors-access.md)
- [x]  HC-20c Drive "Parent OS input" folder read-only into the review queue (S) (after: HC-20a) (docs/specs/hc-connectors-drive.md)
- [x] HC-21 Merge gate reads review and acceptance trailers from the whole commit message (S) #tooling (docs/specs/gate-trailer-parsing.md)

Feature list (PM's choice, cap 3): `hc-phase1-foundation`, `hc-phase1-holidays`, `hc-phase1b-school-dates`, `hc-phase1-triage`, `hc-phase1-review-runs`, `hc-phase1-app`, `hc-phase1-invites`, `hc-phase1b-invites`, `hc-phase1-digest`, `hc-phase1b-loui`, `hc-phase1b-rebrand`, `hc-phase1b-release`, `hc-connectors-delivery`, `hc-connectors-access`, `hc-connectors-drive`, `gate-trailer-parsing`

## Assumptions

- 2026-11-29: one dedicated Drive folder named "Parent OS input" may be read, read-only; Dan's personal Drive stays a non-goal (GOAL.md updated; hc-connectors-drive).
- 2026-11-29: delivery runs once a day after triage plus Sunday morning for the digest (hc-connectors-delivery).
- 2026-11-29: if an event cannot carry our item key, the run matches by title + date and then updates (hc-connectors-delivery).
- 2026-11-29: the two-parent allowlist is app configuration checked in Cloudflare and the app; Dan creates the Access app after the mission, tests use fakes (hc-connectors-access).
- 2026-11-29: Drive dedupe key is file id plus modified time or content hash; architect decides (hc-connectors-drive).

## Parked

- Nothing parked.

## Cost

- session `70463691-4669-5ddc-9303-af0eec2ede3a`: $10.87
- Total: $10.87 of the $80.00 cap (estimate from the transcript, not a bill).
- Continuations: 1 of 50.

## Time

- Start: 2026-11-29T15:41:15Z
- End: 2026-11-29T17:15:14Z
- Hours: 1.6 of the 8.0 cap.

## Gate verdicts

| time (UTC) | verdict | sha | codes |
|---|---|---|---|
| 2026-11-29 17:02 | fail | 27f0267 | lint-failed, open-prd-questions, acceptance-unmapped, no-approved-prd |
| 2026-11-29 17:04 | pass | 8ed065c | open-prd-questions, acceptance-unmapped, no-approved-prd |

## For Dan: before go-live
Built and tested with fakes only; nothing real was sent and no real calendar was changed (one test event was created and deleted, one draft created and deleted).
- **Digest time:** your brief said "Sunday morning", but the approved digest spec says Sunday 19:00. I kept 19:00; the delivery run goes just after it (19:30). Say if you want it moved.
- **G1:** check that the Gmail connector can really send (not only draft). If not, the digest falls back to Apps Script or Cloudflare Email Routing (ADR 0007).
- **G2:** create the scheduled delivery task with only the tools in `automation/delivery/config.json`, and confirm the exact connector tool names (TD-025). If a task can't be limited to those tools, delivery moves to Apps Script.
- **G3, your setup steps** (docs/DEPLOY-CHECKLIST.md): two dedicated calendars, share the Family/personal/work calendars with the assistant account, fill the `REPLACE_WITH_*` values in both `config.json` files (the runs refuse to start until then), create the Cloudflare Access app (two parent emails, one-time PIN, bypass paths), set `DELIVERY_TOKEN`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, and create the "Parent OS input" Drive folder (the only folder in the assistant's Drive).
- **Keep `ADAPTERS=google` in production** even though nothing reads it any more (TD-023).
- **Tests:** 22 of 24 acceptance tests admitted. Two passed before the build and were retired; their behaviours are covered by unit tests instead. Drive criterion 3 (skipped files) has no locked test (TD-029). The independent second reading had to run in a scratch copy because the tooling can't do it for this project yet (TD-028, worth fixing in danfactory).
- **Later (tech debt):** no injection eval for the delivery prompt and no screen for stuck deliveries (TD-024, TD-029); the halt can be cleared with no cool-off (TD-026); a cancel doesn't re-check the allowlist (TD-027).
