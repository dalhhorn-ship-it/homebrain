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
