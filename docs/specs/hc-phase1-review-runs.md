# PRD: Review queue and run reports

> Status: approved · 2026-11-29 · by mission hc-phase1 · Owner: product-manager · Backlog: M1 HC-8, HC-8b

## Problem
Triage will sometimes be unsure (unclear year or kid, "moved?" notices). Without a queue, unsure items either pollute the calendar or vanish. And without run reports, nobody can tell whether the automation ran, what it read, or what it cost, so trust erodes and a silent failure goes unnoticed.

## Goal and success measure
Per docs/GOAL.md: low noise and trust. Success: every unsure item lands in one queue and is resolved in a tap, and every automation run is visible in the app. A missing daily run is noticed within 36 hours.

## Users and user stories
- As a parent, I want to accept, edit or discard unsure items so that nothing wrong gets onto the calendar.
- As a parent, I want to see what each automation run did so that I can trust it without reading logs.
- As a parent, I want a warning if triage stopped running.

## Scope
In:
- Review queue: list of review items (low confidence, "Verplaatst?"/"Geannuleerd?", unmapped kid, Plan drafts). Each shows title, proposed Date/Card, source mail subject and reason. Actions: accept, edit then accept, discard.
- Accepting applies the normal visibility rules (same as an item created by hand: audience, kid, calendar routing and noise budgets). It does not bypass them. Accepting a "Verplaatst?" updates the linked Date.
- Run reports (A1 to A10 and later): started, duration, status (success, partly failed, failed, reason in plain Dutch), read (processed and skipped counts per sender), made (Dates, Cards, summaries, review items with titles and links to source), dropped (past, boilerplate), sent on (invites created, held back by budgets), cost (tokens against cap), errors.
- Meer → Automatisering: runs newest first, each expandable.
- Digest: one line per automation per week, e.g. "Triage: 6 runs, 14 mails, 3 Dates, 5 Cards, 1 te controleren".
- Missed-run watch: no triage report for more than 36 hours means a warning on Overzicht (backend rule, no Claude call). It clears after the next successful report.
- Reports contain counts, titles and links only, no email bodies.

## Non-goals
- Push notifications for warnings (M2).
- Editing or re-running runs from the UI.
- Learning from discards (A10).
- Cost in money, only token counts.

## Acceptance criteria
1. Given a review item "Studiedag, jaar onduidelijk", when I accept it, then a Date is created that follows the same visibility and calendar-routing rules as a hand-made Date, and the item leaves the queue.
2. Given an item for a kid-less mail, when I edit the kid then accept, then the Date carries the chosen kid.
3. Given a review item, when I discard it, then nothing is created, the item leaves the queue and is recorded as discarded.
4. Given a "Verplaatst?" item linked to a Date, when I accept with a new date, then that Date is updated and no second Date is made. When I discard, the Date stays unchanged.
5. Given an accepted item that would exceed the noise budget for the Family calendar, then it is created and still delivered (no missed dates), one review item "ruisbudget overschreden" is raised, and the run report shows it as over budget. (Revised 2026-11-29 by mission hc-phase1, see Decision log.)
6. Given the Klassenbrief 4 triage run, when I open Meer → Automatisering, then the newest run shows: status success, 1 mail read, 2 Dates in Toetsen (titles), 2 practise Cards, 0 invites, dropped count, token usage.
7. Given a run where one mail failed to parse, then status is "gedeeltelijk mislukt" with a plain Dutch reason, and the other mails' results are shown.
8. Given a week with 6 triage runs, then the digest data contains exactly one triage line with correct totals.
9. Given the last triage report is 37 hours old (fixed clock), then Overzicht shows a warning. Given 35 hours, no warning. Given a new successful report, the warning disappears.
10. Given any stored run report, then it contains no email body text (checked against fixture mail text: no sentence from the fixture bodies appears in the report).
11. Given an empty queue or no runs, then the screens show a clear Dutch empty state.

## UX / behaviour notes
- Queue is reachable from Overzicht (count badge) and Meer. Phone first: one item per card, three large actions.
- Failed runs are shown expanded by default.
- Warning copy is Dutch and plain: "Triage heeft al meer dan 36 uur niet gedraaid."

## Risks and assumptions
- Riskiest: a queue nobody opens. Mitigation: count on Overzicht and digest line "te controleren". Measured later through discard and review rates.
- Assumption: the 36-hour check runs on the backend at a fixed daily time and can be driven by an injected clock in tests.
- Assumption: only triage (A1) reports in this phase, but the report format is generic for other automations.
- Assumption: discarded items are kept as a record (title and reason only) for later learning, not shown in the queue.
- Assumption: token cost is reported as counts supplied by the run, not verified by the backend.

## Effort and sequencing
M for HC-8, S for HC-8b. Both depend on HC-6 (items and reports are produced there). Build HC-8b first (small, and HC-6 needs somewhere to write), then HC-8.

## Open questions
None blocking (assumptions above).
