# Mission: Home Copilot Phase 1

<!-- mission:start -->
slug: hc-phase1
status: stopped
go: "go start"
date: 2026-11-29
started_at: 2026-11-29T10:12:08Z
branch: mission/hc-phase1
milestone: M1
features: 10
caps: usd=50 hours=20 continuations=100
scope_in: All of BACKLOG M1 (HC-1..HC-16 + HC-8b): skeleton, threat model, data foundation, Google sign-in, holiday import (north), daily triage, batch backfill, review queue, run reports, 5-tab responsive app + Plan, invites, Sunday digest, Loui's week, wall mode, security audit + deploy checklist; read-only reading of the forwarded batch email to build anonymised fixtures
scope_out: push/merge to main or production deploy; sending real invites or email; changing or labelling Gmail; creating or editing Google calendars; committing real emails or child data; push notifications and partner work calendar (M2); creating accounts or cloud resources (Cloudflare, Google OAuth): build against stand-ins and park with a note
<!-- mission:end -->

Report: [hc-phase1-report.md](hc-phase1-report.md).

## Brief
Request: build Phase 1 of Home Copilot (M1: HC-1..HC-16 + HC-8b) autonomously from docs/GOAL.md and docs/OPERATING-MODEL.md; morning report for Dan.
Plan of attack: (1) product-manager groups M1 into <=10 feature PRDs, approved by mission, assumptions recorded; copilothome is inspiration only. (2) software-architect: threat model + design ADRs, stack confirm (Workers + D1 default), slice table. (3) test-writer: locked acceptance tests on Klassenbrief 4, anonymised batch set and an injection fixture. (4) up to 3 developers in parallel worktrees, landed one at a time on the mission branch after gate + reviewer. (5) task-completion-validator every item; ui-comprehensive-tester at phone/tablet/laptop. (6) HC-16 audit + checklist, karen + jenny, morning report.
Scope in / out: see header. Feature cap 10. Caps: usd 50, hours 20, continuations 100 (budget is a price-table estimate; Stop hook's first real overnight run).
Reply go to start.

## Decision log
- 2026-11-29 Assumption: the session may only push to claude/confident-maxwell-mcc7n6, so mission/hc-phase1 is pushed there (git push origin mission/hc-phase1:claude/confident-maxwell-mcc7n6); main is never touched.
- 2026-11-29 Assumption: 8 PRDs approved by mission (foundation, holidays, triage, review-runs, app, invites, digest, loui); HC-2 threat model and HC-16 audit are design/security work under those PRDs, not separate features.
- 2026-11-29 Assumption: real Google (OAuth, Calendar, Gmail send) and Cloudflare preview are built behind stand-in adapters; real wiring parked until Dan provides accounts.
- 2026-11-29 Assumption: processed mail is tracked in the app store, not as a Gmail label (Gmail changes out of scope).
- 2026-11-29 Assumption: holiday dates come from a reviewed in-repo data file with source and retrieval date; region noord.
- 2026-11-29 Assumption: Klassenbrief 4 "Maandag" resolves against sent date 18-09-2026 (dropped as past); one practise card per test, 2 days before.
- 2026-11-29 Assumption: cross-device refresh by polling ≤5 s; wall mode via revocable read-only link, default "Hele gezin"; office hours 08:30–17:30.
- 2026-11-29 HC-1 assumption: public feature routes mount under /auth, app under /api/app, automation under /api/automation/v1, wall under /api/wall; no preview URL (no Cloudflare account), HC-1 runs locally via `npm run dev`. Added @types/node (node:sqlite typings) beyond ADR 0004's dep list. The app page placeholder lives in the dev server; the real shell (public/, src/ui/) is HC-9.
- 2026-11-29 Assumption: acceptance tests written after a feature already exists (HC-1 c1–c3, c12–c14 pass without new behaviour) are removed from the locked suite; those criteria stay covered by unit tests and check scripts.
- 2026-11-29 Assumption: acceptance tests must use public interfaces (HTTP API, createTestApp, store API), not raw SQL inserts; test-writer rewrites c4–c9.
- 2026-11-29 Assumption: the auth stand-in reaches tests through the feature registry (HC-4 cross-slice request), applied by the coordinator as an HC-1 harness fix.
- 2026-11-29 Assumption: HC-3/HC-4 assumptions as reported by their developers (date kinds incl. test; card types taak/oefenen/meenemen; rollover in August idempotent per year; PARENTS allowlist fails closed; /auth/login 503 without provider; session cookie __Host-hc_session, SHA-256 in D1, 30 days).
- 2026-11-29 Parked: holiday dates (data/holidays/holidays.json) are unverified (verified:false) because rijksoverheid.nl is blocked by the network; Dan should check region noord 2026–27 and 2027–28 against the official table before go-live.
- 2026-11-29 Assumption: the calendar noise budget and held-back count (review-runs AC5) are owned by the HC-11 invite publisher; HC-8/HC-8b only display them.
- 2026-11-29 Decision: noise budget over the limit DELIVERS the invite anyway and raises one review item ("ruisbudget overschreden"); counted as overBudget, not held back. Reason: GOAL acceptance 1 (no missed study days) outranks 2 (quiet calendars). invites PRD AC10 stands; review-runs c5 revised to match.
- 2026-11-29 Assumption: HC-10 drafts show in a "Concepten" section in Taken (PRD said Inbox as concept); projects tables are extra scope inside HC-10 paths, logged TD-007.
- 2026-11-29 Note (after stop): Dan renamed the product to Parent OS (parent-os); docs renamed; UI strings in code follow in mission hc-phase1b.
