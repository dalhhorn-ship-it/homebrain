# PRD: Morning schedule (digest 07:00, triage 06:30, delivery 07:15)

> Status: approved · 2026-11-29 · by user in chat · Owner: product-manager · Backlog: small change to hc-phase1-digest and hc-connectors-delivery

## Problem
Dan is a morning person and said: "Run it 07:00 always run in the morning". Today the digest is Sunday 19:00, triage has no time, and delivery runs after triage plus after the digest.

## Goal and success measure
Serves GOAL outcome "Sunday digest replaces reading newsletters". Success: the Sunday digest and calendar invites arrive by about 07:15 and the digest includes that morning's triage.

## Users and user stories
- As Dan, I want everything to land in the morning so that I read it with my coffee.

## Scope
All times Europe/Amsterdam local, DST-safe, idempotent as before.
- Digest queued Sunday 07:00 (was 19:00).
- Triage run daily 06:30 (was "daily", untimed).
- Delivery run daily 07:15, which also covers the Sunday digest (replaces the "just after 19:00" run).
- Docs: hc-phase1-digest, hc-connectors-delivery Scope 3, automation/triage/RUNBOOK.md, automation/delivery/RUNBOOK.md, DEPLOY-CHECKLIST.

## Non-goals
Per-user times, configurable schedules, any change to digest content or delivery logic.

## Acceptance criteria
1. (replaces hc-phase1-digest c1) Given the clock at Sunday 2026-12-06 07:00, when the digest job runs, then exactly one digest per parent is queued; at 06:59, at 19:00, or on a weekday nothing is queued.
2. (replaces hc-phase1-digest c2) Given the last Sundays of March and October, when the schedule is evaluated, then the digest fires once at 07:00 local.
3. Given the triage and delivery RUNBOOKs, when read, then they state triage 06:30 and delivery 07:15 daily, Europe/Amsterdam.
4. Given hc-phase1-digest, hc-connectors-delivery Scope 3 and DEPLOY-CHECKLIST, when read, then none still mentions 19:00 or a post-19:00 delivery run.
5. Criteria 3 to 11 of hc-phase1-digest still pass unchanged.

## UX / behaviour notes
The digest at 07:00 reads triage output from 06:30; delivery at 07:15 sends it.

## Risks and assumptions
- Locked acceptance tests c1 and c2 in tests/acceptance/hc-phase1-digest/digest.test.ts change; the commit needs `Acceptance-Change: morning-schedule` from test-writer, after approval, and the baseline is re-ratcheted.
- Assumption: triage finishes within 30 minutes; if not, the digest misses that morning's items.

## Effort and sequencing
S. One slice: tests c1/c2, schedule config, docs. No dependencies.

## Open questions
- Does "week ahead" still start on the coming Monday when sent Sunday morning? Recommendation: yes, keep Mon-Sun of the coming week, so criterion 5 and the current content stay unchanged.
