# PRD: Social Schools klassenbrief card for Dan

> Status: approved · 2026-11-30 · by user in chat ("Ja") · Owner: product-manager · Backlog: M5 / HC-32

## Problem
Social Schools mails ("Er is een nieuwe klassenbrief") only notify; the letter lives in the portal/attachment. Today the daily run makes an unassigned card "Klassenbrief lezen in Social Schools", which nobody owns and which does not get the letter into Drive.

## Goal and success measure
Each such mail yields one card owned by Dan to save the letter in Drive 'Key docs' (GOAL: nothing from school falls through). Measure: one Dan-owned card per notification, no manual standing card.

## Users and user stories
- As Dan, I want a card with the steps so that I drop each klassenbrief in Key docs the next day.

## Scope
- Triage payload gains an optional marker on a card item: `action: "drive_drop"` (a marker on a card, not a new item type: reuses card flow and dedup).
- The triage PROMPT sets it only for sender socialschools.eu notifications whose content is in the portal/attachment. Attachments are still never opened.
- Server builds the card: title "<Klassenbrief|Nieuwsbrief> <groep, if known> in Drive-map 'Key docs' zetten"; owner Dan (env `DRIVE_DROP_OWNER`, default 'Dan'); kid from the group; due next day; note with 3 steps (Social Schools-app, Delen, opslaan in Key docs); existing mail source link.
- Dedup per mail; no review queue item.

## Non-goals
Opening attachments, downloading or uploading to Drive, other senders, changing owner logic elsewhere (ADR 0003).

## Acceptance criteria (via POST /api/automation/v1/runs/:runId/mails)
1. Given a socialschools.eu mail with the marker, when posted, then one card exists with owner Dan, the fixed title, due next day, the 3-step note and the mail link; no review item.
2. Given the same mail re-posted, then still one card.
3. Given the marker from a non-socialschools sender, then the marker is ignored and a normal card results (owner Unassigned, normal title).
4. Given a payload with any owner/assignee field, then it is ignored; owner comes only from server config.
5. Given automation/triage/PROMPT.md, then it documents the rule and still says no opening attachments.

## UX / behaviour notes
Group unknown: title omits it, kid unset. Title word is Nieuwsbrief when the mail says so, else Klassenbrief.

## Risks and assumptions
Assumption: sender check uses the mail's From domain, server-side. Risk: prompt mislabels non-portal mails; mitigated by the sender gate.

## Effort and sequencing
S, one slice. Operational: once live, the agent marks the standing card (system_key manual:socialschools-nieuwsbrief-drive) done.

## Open questions
None.
