# Mission: Real delivery via Claude connectors (HC-20)

<!-- mission:start -->
slug: hc-connectors
status: active
go: "go"
date: 2026-11-29
started_at: 2026-11-29T15:41:15Z
branch: mission/hc-connectors
milestone: M1
features: 3
caps: usd=80 hours=8 continuations=50
scope_in: HC-20: app outbox + separate delivery run (Calendar + Gmail-send tools only, fixed calendars and parent addresses, idempotent); Cloudflare Access sign-in (fail closed, stand-in off in production); Drive input (one folder, read-only, into the review queue); delivery-run prompt and setup notes; small GOAL.md change (one Drive input folder may be read); ADR 0003/0007 updates; live check = one test event created+deleted on the assistant calendar and one unsent Gmail draft; acceptance tests; reviewer/gate fixes; karen + jenny; morning report; PRDs hc-connectors-* with recommended answers (dedicated 'Parent OS input' folder; daily delivery after triage + Sunday morning digest; title+date fallback match)
scope_out: push/merge to main or production deploy; sending real invites or email to anyone; changing real calendars beyond the one test event; creating the scheduled task, Cloudflare Access app, accounts or cloud resources; committing real emails or child data; push notifications (HC-17); partner work calendar (HC-18); landing page
<!-- mission:end -->

## Brief
Dan replied 'go' (2026-11-29) to the brief posted in chat: mission hc-connectors makes invites, the Sunday digest and parent sign-in real without a Google OAuth client, via Claude's Calendar/Gmail/Drive connectors (separate delivery run fed by an app outbox) and Cloudflare Access. Plan: PM splits PRD (<=3), architect finalises ADR 0007 + 0003 rows, test-writer locked tests with fakes + second reading, developers in slices (outbox+delivery run, Access, Drive), live check (test event create+delete, one unsent draft), reviewer+gate per landing, karen+jenny, morning report. Scope out: main/production, real sends, real calendar changes beyond the test event, creating scheduled task/Access app/cloud resources, real emails/child data, HC-17, HC-18, landing page. Feature cap 3. Caps $80, 8 h, 50 continuations. Go also accepts the recommended answers: one 'Parent OS input' Drive folder; daily delivery after triage + Sunday morning digest; title+date fallback match.

## Decision log
- 2026-11-29 Assumption: one dedicated Drive folder named "Parent OS input" may be read, read-only; Dan's personal Drive stays a non-goal (GOAL.md updated; hc-connectors-drive).
- 2026-11-29 Assumption: delivery runs once a day after triage plus Sunday morning for the digest (hc-connectors-delivery).
- 2026-11-29 Assumption: if an event cannot carry our item key, the run matches by title + date and then updates (hc-connectors-delivery).
- 2026-11-29 Assumption: the two-parent allowlist is app configuration checked in Cloudflare and the app; Dan creates the Access app after the mission, tests use fakes (hc-connectors-access).
- 2026-11-29 Assumption: Drive dedupe key is file id plus modified time or content hash; architect decides (hc-connectors-drive).
- 2026-11-29 Live check (main agent, this session's connectors): Calendar connector lists only the assistant's own calendar (no Family/personal/work calendars subscribed). Created one test event there (notificationLevel NONE, no attendees) with marker `[parent-os:key=test:hc-connectors:0001]` in the description; get_event returned the marker intact and search_events found the event by the marker; event deleted (status cancelled). create_event/update_event have no extendedProperties, so the item key lives in a description marker. search_events covers the primary calendar only. Gmail: one draft with no recipients created and deleted, nothing sent. Assumption: delivery writes events to the assistant calendar and reaches the other calendars either by id (calendar shared with the assistant account with edit rights, a go-live step for Dan) or as attendee invites; key-marker match first, title+date fallback second.
- 2026-11-29 Assumption (architect's design risks, decided by main agent): (1) if the go-live checks fail (no real Gmail send, or no per-tool limit for a scheduled run), the fallback is the ADR 0007 option Apps Script, or Email Routing for the digest only; this is a go-live decision for Dan, not built in this mission. (2) The digest keeps its approved content (HC-13), rendered by the app from a fixed template with scrubbed, capped titles; no link-only digest. (3) Schedule: delivery daily after triage, plus a run just after the Sunday 19:00 digest job. (4) The app config owns parents and calendar keys; the run config mirrors them and a mismatch fails closed (echo check). (5) Locked invite/digest acceptance tests get an outbox-drain step written by the test-writer. (6) Drive-sourced items always go to review. (7) Access bypass paths are listed in docs/DEPLOY-CHECKLIST.md; the old Google OAuth config, session table and ADAPTERS are kept but unused (logged in TECH-DEBT) rather than deleted. (8) Uncertain/expired digests show in Automatisering with plain text; no "send again" button (later).
- 2026-11-29 Assumption (correction): the brief and Dan's go said "Sunday morning digest", but the approved digest PRD (HC-13) fixes Sunday 19:00 Europe/Amsterdam. 19:00 stands; the delivery run goes just after it. Flag for Dan in the report.
