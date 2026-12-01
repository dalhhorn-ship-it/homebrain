# PRD: Delivery without work invites (for now)

> Status: draft, awaiting Dan's approval · Owner: product-manager · Backlog: M6 / HC-44

## Problem
Dan (2026-12-01): "linking work calendars, that is a late game thing". Today the delivery run refuses to start while any `REPLACE_WITH_` value is left in `automation/delivery/config.json` (automation/delivery/PROMPT.md rule 6, ADR 0007, docs/DEPLOY-CHECKLIST.md G3). That includes `calendars.work` and `workAttendee`. So the Familie calendar, the parent invites and the Sunday digest cannot go live until Dan has a work calendar and his work address in place, which he does not want to do yet.

## Goal and success measure
Serves GOAL outcome "fixed dates reach us as calendar invites" (family and both personal calendars) and the Sunday digest; the work calendar (GOAL criterion 2, "fewer than 3 per month to work calendars") becomes a later switch. Success: Dan goes live with only the Familie id and the two parent addresses filled in; the first real run delivers family invites and the digest; no work item is created, lost or stuck; switching work on later is a config change only.

## Users and user stories
- As Dan, I want to go live without a work calendar so that the family invites and the digest start now.
- As Dan, I want to switch work invites on later by filling two values, with nothing lost or flooded.
- As a parent, I want a missing family id or parent address to still stop the run, so that nothing goes to a wrong place.

## Scope
Findings from the code (no change needed unless stated):
- The app already queues no work item while the secret `WORK_EMAIL_DAN` is unset (`workFreeTarget` and `workBusyTarget` return nothing, src/features/invites/domain/targets.ts). Work items are derived from the Dates at every planning run, never stored as a to-do list, so there is no backlog to lose: turning work on later makes the planner create what is due then.
- The refusal is prompt-level only; the run's procedure never reads `workAttendee` (attendees come from the outbox payload, checked by the echo).

Changes:
1. **Marking "not set":** `calendars.work` and `workAttendee` are `null` in `config.json` (a missing key means the same). A placeholder string is not a way to switch off. The run's `REPLACE_WITH_` refusal still applies to every value that is not null: the Familie id and the parent addresses stay mandatory.
2. **Run (PROMPT.md rules 3 and 6):** with `calendars.work` null, an item whose `payload.calendarKey` is `work` is not delivered: the run makes no connector call and acks it `failed` with `code: "not_allowlisted"` (the existing final code, no retry). Family items and all mail are delivered as usual. The run report counts these as `refused`.
3. **Skipped, not queued (decision):** work items are skipped, not kept waiting. Reason: the planner rebuilds them from the Dates, so nothing is lost by skipping; a waiting queue would age, fill the outbox and release a burst of stale invites the day work is switched on. The normal way to be "off" is to leave `WORK_EMAIL_DAN` unset in the app, so nothing reaches the run in the first place; step 2 is the safety net when the two are out of step (the refused items then show in the existing "needs a look" list, so nothing disappears silently).
4. **App, work switched off:** while `WORK_EMAIL_DAN` is unset, the publisher leaves work rows alone: it creates none and does not enqueue a cancel or update for a work event sent earlier (today an unset address would make every sent work event look "out of scope" and queue a cancel to a calendar the run no longer serves). Rows stay as they are until work is switched on again.
5. **Doc changes (same change):** DEPLOY-CHECKLIST G3 (line 12: work calendar and work address optional, `null` until Dan wants them; "Werk-uitnodigingen" calendar moves to a later step; the refusal applies to non-null values) and the `WORK_EMAIL_DAN` row in section 2 (line 37: "optional; unset = no work invites"); PROMPT.md rules 3 and 6; the `$comment` in config.json and the file itself (work values null); automation/delivery/RUNBOOK.md; ADR 0007 gets a short addendum (decision log, not a rewrite); threat model T9 (work invites off by default strengthens it: no attendee other than Dan's address, and none at all while unset) and T10 (the config guard now refuses on non-null placeholders; a null work value means "off", not "unguarded": the recipient and calendar allowlists still apply to whatever is configured); GOAL.md "Phase 1" paragraph (work calendar delivered in a later step, no change to the outcomes).

## Non-goals
Partner's work calendar (HC-18); a settings screen for work invites (the HC-38 matrix keeps its "Agenda + uitnodiging" switches as they are); making the Familie id or parent addresses optional; a new ack state "skipped" in the outbox; replaying or rescheduling old work items.

## Acceptance criteria
1. Given config.json with the Familie id, both parent addresses real and `calendars.work` and `workAttendee` null, when the delivery run starts, then it does not refuse and carries out family events and mail.
2. Given the same config and a remaining `REPLACE_WITH_` in the Familie id or a parent address, when the run starts, then it stops with `errors: 1` and a code, as today.
3. Given `calendars.work` null and an outbox item with `calendarKey` "work" (stale or out-of-step), when the run claims it, then no connector call is made, the item is acked `failed` / `not_allowlisted`, it is counted as refused, and it shows in the "needs a look" list.
4. Given `WORK_EMAIL_DAN` unset and a confirmed study day with visibility `work`, when the publisher plans, then no work outbox item is created and family items for the same period are unchanged.
5. Given a work event already sent (row state `sent`) and `WORK_EMAIL_DAN` now unset, when the publisher plans, then no `event.cancel` or `event.update` for it is queued and the row stays `sent`.
6. Given work switched off for weeks and then `WORK_EMAIL_DAN` and `calendars.work` filled in, when the publisher plans, then the study days, holidays and attended events that are due are queued once each (no duplicates for rows already sent), and the monthly-budget monitor may raise its usual one review item.
7. Given any config, then no address, calendar id or message text is printed in the run report (unchanged).
8. Docs: DEPLOY-CHECKLIST G3 and the `WORK_EMAIL_DAN` row, PROMPT.md, config.json comment, RUNBOOK, ADR 0007 addendum, threat model T9/T10 and GOAL Phase 1 text all say work is optional and how "not set" is written; `bash scripts/check.sh` passes.

## UX / behaviour notes
No screen changes. The only visible effect for Dan is a shorter G3 checklist. A work item refused by the run (criterion 3) appears in the existing outbox attention list with code `not_allowlisted`.

## Risks and assumptions
- Riskiest: the two switches (app secret and run config) drift apart, for example `WORK_EMAIL_DAN` set while `calendars.work` is null. Result is a daily trickle of refused items in the attention list, not a wrong send. Mitigation: the G3 line states both must be set together or both left off; criterion 3 pins the safe behaviour. A published item that failed has its hash cleared and is planned again next run, so the trickle repeats daily until fixed (acceptable for a misconfiguration; it is visible).
- Assumption: PROMPT.md is read by the scheduled run as written; the null handling is prompt-level, like the current refusal (T18 residual risk unchanged).
- Assumption: acking with the existing `not_allowlisted` code is better than a new ack state, which would touch the outbox, the ack route and the echo check (not S).

## Effort and sequencing
S: one small publisher guard with tests (criteria 4-6), prompt and config edits, docs. No dependency. Do before the first real delivery run (the G3 step Dan was about to do).

## Open questions
1. Marker for "not set": `null` (recommended, default) or leave the key out? Default: null in the shipped config.json, absent also accepted.
2. Should the dry run (`DRY-RUN`) also ignore a null work calendar? Default: yes, it never touches the work calendar anyway.
