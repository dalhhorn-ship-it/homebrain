# PRD: Parents in Settings (on/off) and "all kids" for holidays

> Status: approved · 2026-12-01 · by user in chat ("ok", incl. the recommended answers to the open questions) · Owner: product-manager · Backlog: HC-46 (parents in Settings), HC-47 (holiday for all kids)

## Problem
A. Delivery-facing parents come from the Worker env var `PARENTS` (JSON list of {email, owner}). It drives sign-in (Access + appGuard, src/features/auth), digest and weekmail recipients, and the attendees of Family calendar invites (src/features/invites/domain/targets.ts). Changing it needs a secret edit and redeploy. Incident 2026-12-01: `PARENTS` still held a placeholder partner address on a real foreign domain, so the first delivery run put that address on Family events as attendee. The publisher also hard-requires two parents (publisher.ts:30), so running on one parent is not possible. `automation/delivery/config.json` `recipients` is a second, mail-only allowlist.
B. Accepting a holiday review item asks for a kid (review UI, src/features/review/ui/index.tsx:66, `needs: "kid"` only for `unknown_group`). Holidays and study days normally apply to every kid, so the picker is wrong or forces a pick. Data already supports "all kids": study days store `kid_id` null = both kids (holidays/domain/import.ts:103).

## Goal and success measure
Mail and invites only reach parents Dan has switched on in the app, and Dan can run on one parent today. Holidays apply to all kids in one tap. Traces to GOAL: reliable parent mail/calendar delivery without surprises. Measure: after the change, a delivery run with only Dan active creates events with no other attendee.

## Users and user stories
- As Dan, I want to switch each parent on or off in Instellingen so that only active parents get mail and invites.
- As Dan, I want to edit a parent's address in the app so that a wrong or placeholder address never needs a redeploy.
- As a parent reviewing a holiday, I want "Alle kinderen" so that I do not pick a kid for something that applies to all.

## Scope
Part A (HC-46), thin slice first:
1. Settings section "Ouders" in Meer > Instellingen: up to 2 rows (name/owner, email, active toggle). Stored in D1 beside the HC-38 settings; every change written to `settings_audit` (who, old, new) in the same batch.
2. Digest, weekmail, invite attendees and cancels read the ACTIVE parents from settings.
3. One-time seed from env `PARENTS` when the settings table has no parents; after that settings win. Seed-time rows that look like placeholders are not special-cased: Dan reviews them.
4. Sign-in allowlist stays in env/Cloudflare Access (security boundary, unchanged). A parent in Settings who is not on the allowlist can receive mail but not sign in.
5. Outbox items queued before a switch-off: re-checked at claim time against active parents. A disabled address is dropped from attendees (event kept if one attendee remains or none is needed); mail to a disabled parent is not sent and is marked cancelled in the outbox. Fail closed.
6. `config.json` `recipients`: keep as a second allowlist (defence in depth, outside the app and so safe if app data is wrong). The app's echo check against settings is the authority; a mismatch refuses the send. Trade-off noted: two lists must both contain Dan; removing the duplication would drop the only control outside D1.

Part B (HC-47): in the review accept UI for kind holiday or study_day, add option "Alle kinderen" (stores `kid_id` null, as study days already do). Satisfies `needs: "kid"`. Existing views already treat null as every kid (verify in views.ts and the week schedule). Other kinds keep the single-kid picker.

## Non-goals
- No change to who may sign in; no email-based login management in the app.
- No more than 2 parents, no roles/permissions, no per-parent channel switches (HC-38 matrix unchanged).
- No "pick any subset of kids" for holidays (only one kid or all; there are two kids). No schema change to Dates.
- No work-calendar invites (off since 2026-12-01).

## Acceptance criteria
A1. Given settings with Dan active and partner off, when the delivery run plans a Family event, then attendees are exactly Dan's address.
A2. Given both active, when planned, then both are attendees; given none active, then the change is rejected.
A3. Given only Dan active, when the Sunday digest and Saturday weekmail run, then no mail is queued for the partner and the job does not error.
A4. Given an invalid email (no @, spaces, empty), when saved, then it is rejected with a Dutch message and nothing changes; a third parent cannot be added; two equal addresses (case-insensitive) are rejected.
A5. Given any change (toggle or address), then a `settings_audit` row records time, parent, old and new value, and appears in the audit list.
A6. Given an outbox invite queued with partner as attendee, when the partner is switched off before claim, then the claimed payload no longer contains the partner; a queued mail to the partner is not sent.
A7. Given the settings table has no parents and `PARENTS` is valid, when the app first reads it, then rows are seeded once; given they exist, later `PARENTS` edits do not change them.
A8. Given the settings parents list is missing or unreadable, then digest, weekmail and invites send nothing and report an error (fail closed).
A9. Given a person not on the sign-in allowlist, when switched on in Settings, then they still cannot sign in.
A10. Given `config.json` `recipients` lacks an active parent's address, when mail is sent, then the run refuses that recipient.
B1. Given a holiday or study-day review item, when opened, then the picker offers "Alle kinderen" plus each kid; for other kinds it does not.
B2. Given "Alle kinderen" accepted, then the Date is saved with `kid_id` null, review item resolved, and the holiday shows for every kid in Schema, Mijn week and the wall.
B3. Given a holiday needing a kid, when "Alle kinderen" is chosen, then no "kind is verplicht" error appears; with nothing chosen it still appears.
B4. Given import of the same holiday again, then dedup keeps one Date (no duplicate per kid).

## UX / behaviour notes
Toggle rows with plain Dutch labels ("Ontvangt mail en uitnodigingen"). The last active parent's toggle is disabled with a hint. Show a note that sign-in is managed elsewhere. Empty state: "Geen actieve ouder: er wordt niets verstuurd."

## Risks and assumptions
- Sign-in lockout (highest impact): mitigated by not touching the sign-in allowlist; Settings can never remove access. Assumption: Dan's address stays in env `PARENTS` as the sign-in source (the seed reads the same variable).
- Stale placeholder seeding repeats the incident: seed once, show the list in Settings, Dan confirms after deploy (test with Dan only active before enabling partner).
- Behaviour already queued/published: events already carrying the partner as attendee are not edited retroactively except on next update or cancel (existing TD-027 re-check).
- Two sources (env and settings) for parents may confuse; document in docs and an ADR.
- Assumption: all holiday-kind Dates with null kid are rendered for every kid; to be verified by test B2.

## Effort and sequencing
A: M (settings storage + audit, reader used in 3 features, claim-time re-check, UI). B: S. Order: B first (small, independent), then A with a seed and fail-closed reader first, UI second. Value lane. A new ADR is needed for the parents source of truth.

## Open questions
1. Weekmail goes only to Dan (HC-37 rule: owner Dan). Keep Dan-only when both are active? Recommend yes; digest goes to all active.
2. Keep `config.json` `recipients` as second allowlist? Recommend yes.
3. When partner is switched off, drop only the attendee (recommend) or cancel the invite?
4. Is "Alle kinderen" enough, or is a multi-select needed? Recommend enough while there are two kids.
5. Should Settings also show whether each parent can sign in? Recommend not now.
