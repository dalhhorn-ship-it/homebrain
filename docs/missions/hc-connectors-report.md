# Mission report: hc-connectors

Verdict: stopped by the user (status stopped).

Go words recorded in the mission file (check them against the chat; the agent wrote them): "go"

Mission: Real delivery via Claude connectors (HC-20) (milestone M1, branch `mission/hc-connectors`).

## Shipped

- [x] HC-20a Delivery via Claude connectors: app outbox + separate delivery run (docs/specs/hc-connectors-delivery.md)
- [x] HC-20b Parent sign-in via Cloudflare Access, fail closed (docs/specs/hc-connectors-access.md)
- [x] HC-20c Drive "Parent OS input" folder into the review queue (docs/specs/hc-connectors-drive.md)

Feature list (cap 3): `hc-connectors-delivery`, `hc-connectors-access`, `hc-connectors-drive`. Older M1 items were shipped by missions hc-phase1 and hc-phase1b.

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
- **Digest time (superseded by HC-22: now Sunday 07:00, delivery 07:15):** your brief said "Sunday morning", but the approved digest spec says Sunday 19:00. I kept 19:00; the delivery run goes just after it (19:30). Say if you want it moved.
- **G1:** check that the Gmail connector can really send (not only draft). If not, the digest falls back to Apps Script or Cloudflare Email Routing (ADR 0007).
- **G2:** create the scheduled delivery task with only the tools in `automation/delivery/config.json`, and confirm the exact connector tool names (TD-025). If a task can't be limited to those tools, delivery moves to Apps Script.
- **G3, your setup steps** (docs/DEPLOY-CHECKLIST.md): two dedicated calendars, share the Family/personal/work calendars with the assistant account, fill the `REPLACE_WITH_*` values in both `config.json` files (the runs refuse to start until then), create the Cloudflare Access app (two parent emails, one-time PIN, bypass paths), set `DELIVERY_TOKEN`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD`, and create the "Parent OS input" Drive folder (the only folder in the assistant's Drive).
- **Keep `ADAPTERS=google` in production** even though nothing reads it any more (TD-023).
- **Tests:** 22 of 24 acceptance tests admitted. Two passed before the build and were retired; their behaviours are covered by unit tests instead. Drive criterion 3 (skipped files) has no locked test (TD-029). The independent second reading had to run in a scratch copy because the tooling can't do it for this project yet (TD-028, worth fixing in danfactory).
- **Later (tech debt):** no injection eval for the delivery prompt and no screen for stuck deliveries (TD-024, TD-029); the halt can be cleared with no cool-off (TD-026); a cancel doesn't re-check the allowlist (TD-027).
