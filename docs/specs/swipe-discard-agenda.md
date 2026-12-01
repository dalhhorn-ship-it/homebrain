# PRD: Swipe left to discard a noise entry in the Overzicht agenda

> Status: draft, awaiting Dan's approval · Owner: product-manager · Backlog: M6 / HC-46 (Dan's request 2026-12-01, after installing the app on his Android phone)

## Problem
Mail triage sometimes puts noise in the agenda, for example "Info avond day a week december 1" (Overig). Today a Date can only be thrown away through Controleren ("Weggooien" on a review item, which sets the Date to `rejected`). A confirmed or already listed entry in Overzicht > AGENDA has no such action, so noise stays on the phone, in Kalender, the wall and the weekmail.

## Goal and success measure
Serves GOAL "For Loui"/parent trust: the agenda only holds what matters. Success: Dan removes a noise row from Overzicht in two gestures (swipe, confirm), can undo a slip, and it never comes back.

## Users and user stories
- As Dan, I want to swipe a noise row away to the left and confirm, so the agenda stays clean.
- As Dan, I want an Ongedaan maken after a slip, because swipes on a phone happen by accident.
- As a user who does not swipe, I want the same action in the entry's detail sheet.

## Scope
1. **Where:** Overzicht AGENDA rows on the phone (touch only). Default: Kalender and Lijst do not get the swipe in this slice, but both get the same "Weggooien" in the detail sheet (item 4) because they open the same sheet. Swipe there is a later slice if Dan wants it.
2. **What discard does (reuse, no new status):** the Date gets status `rejected`, exactly as Controleren's Weggooien does. Every reader already hides `rejected` (digest, my-week, loui-week, schedule week). Invites already sent are cancelled by the next delivery run (publisher: "moved out of scope, cancel what was sent"). Proposed (Voorstel) and confirmed Dates behave the same; the confirm text says "Weggooien?" for both.
3. **Does not come back:** mail is recorded in `processed_mail` by message id, so a later triage run does not re-create the Date. The rejected Date is kept (not deleted), so a re-import cannot revive it. Holiday/school imports that update an existing Date must not flip `rejected` back (architect to verify, see risks).
4. **Recurring Schema rows (BSO, School):** Schema entries are not Dates; a swipe on such an occurrence must not end the series. Default: swipe on a Schema occurrence is not offered; its detail sheet keeps Wijzig and Beëindig as today. Skipping a single occurrence is a non-goal here (open question 1).
5. **Interaction:** swipe left past a threshold reveals a red "Weggooien" action; tapping it opens the confirm "Weggooien?" with Annuleer / Weggooien; after confirming the row disappears and the existing undo toast pattern (HC-33, "Ongedaan maken", sent only after the undo window) is shown. The swipe is horizontal-only: a mostly vertical move scrolls the page; a swipe starting at the left screen edge is left to the browser back gesture. A mouse or keyboard never swipes. A row that is opened by tap still opens its detail.
6. **Accessible path:** a "Weggooien" button in the entry's detail sheet, same confirm, same undo.

## Non-goals
Swipe in Kalender and Lijst; hard delete of Dates; skipping one occurrence of a Schema series; bulk discard; swipe right actions; a trash view or restore screen beyond the undo toast; changing Controleren.

## Acceptance criteria
1. Given a phone (touch) and an Overzicht agenda row for a Date, when I swipe left past the threshold, then a red "Weggooien" shows on the row; a short swipe snaps back and changes nothing.
2. Given the red action, when I tap it, then "Weggooien?" shows with Annuleer and Weggooien; Annuleer leaves the row and data unchanged.
3. Given I confirm, then the row disappears at once, the Date has status `rejected`, and an "Ongedaan maken" toast shows; the discard is sent after the undo window, and Ongedaan maken before that restores the row with no change in data.
4. Given a discarded Date, then it is absent from Overzicht, Kalender, the wall, the digest and the weekmail.
5. Given a discarded Date that had a sent calendar invite, when the next delivery run happens, then the event is cancelled (same behaviour as a rejected Date today).
6. Given the mail that created the discarded Date is seen again in a triage run, then no new Date is created.
7. Given a Voorstel row, then it can be discarded the same way as a confirmed row.
8. Given a Schema occurrence (BSO or School row), then no swipe action is offered and the Schema entry is unchanged.
9. Given a vertical finger move over the list, then the page scrolls and no row reveals; given a swipe starting within the left screen edge, then no row reveals.
10. Given the detail sheet of a Date (opened from Overzicht, Kalender or Lijst), then it has a "Weggooien" button with the same confirm and undo, usable without any swipe (keyboard and screen reader reachable).
11. Given a desktop pointer, then no swipe is active and rows behave as before.
12. Given the wall token, then no read response changes and existing HC-37/HC-40 guard tests still pass.

## UX / behaviour notes
Dutch only. Red action at least 44 px wide, text "Weggooien" (not colour or icon alone). Same wording as Controleren's Weggooien. Reuse the HC-33 toast (src/features/review/ui/index.tsx).

## Risks and assumptions
- Riskiest: gesture conflict with vertical scroll and Android back gesture; test on the real phone (Dan's) and at 360/390 px.
- Risk: an importer (holidays, school dates) could overwrite `rejected` on update (src/features/holidays/domain/import.ts:60 sets status on update). Architect must confirm a rejected Date stays rejected; if not, that is part of this slice.
- Assumption: discarding keeps the row as `rejected`, so no data is lost and undo is simple.
- Assumption: a discard is for Dates only; cards (tasks) are untouched.

## Effort and sequencing
M: one new endpoint or reuse of the review discard path for a Date by id, swipe row component and confirm, detail-sheet button, tests, real-phone check. No ADR unless the architect adds a new status. Can run any time in M6.

## Open questions
1. Schema occurrence: default no swipe, Beëindig as today. Want "skip this one day" later?
2. Kalender and Lijst swipe: default not now, only the detail-sheet button.
3. Undo window length: default the same as Controleren (HC-33).
