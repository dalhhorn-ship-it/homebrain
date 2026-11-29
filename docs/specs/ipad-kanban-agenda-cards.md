# PRD: Better agenda cards

> Status: approved · 2026-11-29 · by mission ipad-kanban · Owner: product-manager · Backlog: M4 / HC-26

## Problem
Agenda items in Overzicht and Kalender are plain text lines. A parent cannot see at a glance what kind of item it is, for which kid, whether it is still a proposal, or when it is.

## Goal and success measure
GOAL.md: a calm overview where the family sees what is coming. Success: each agenda item shows date, kind, kid and status without opening it.

## Users and user stories
- As a parent, I want a clear date block so that I find "when" first.
- As a parent, I want an icon and colour per kind so that tests and study days stand out.
- As a parent, I want to see "Voorstel" versus "Bevestigd" so that I know what still needs a decision.

## Scope
One shared agenda card component used by the Overzicht agenda and the Kalender list/day view, showing:
- Date block: weekday (ma, di...), day number, month (nov, dec). Multi-day items show the start block and "t/m <day> <month>".
- Kind icon and colour from DATE_KINDS (src/core/model.ts): study_day "Studiedag", holiday "Vakantie", birthday "Verjaardag", event "Activiteit", deadline "Deadline", test "Toets", other "Overig". Each kind has a distinct icon and colour token; the colour is never the only signal (icon plus accessible label).
- Kid label (name from kids list; none when the item is for the whole family).
- Time ("14:30") when not all-day; "Hele dag" is not printed, absence of time means all-day.
- Status chip: proposed = "Voorstel", confirmed = "Bevestigd" (rejected items are not shown, as today).
- Title, clamped to 2 lines.
- Today/tomorrow marker: "Vandaag" / "Morgen" chip and highlighted date block.
- Owner avatar: only for card items shown in the agenda (cards have an owner).

## Non-goals
Editing from the card, new date fields (dates have no owner in the model, so no avatar is invented for them; attend is shown as "Ga ik" chip when true), drag, new kinds, week grid redesign.

## Acceptance criteria
1. Given a date on 2026-12-03 (Thursday), when the card renders, then its date block text contains "do", "3" and "dec".
2. Given each of the seven DATE_KINDS, then the card has `data-kind` equal to the kind, an icon element, and an accessible label with the Dutch kind name above; the seven icon+colour combinations are pairwise distinct.
3. Given a date with kid "Loui", then the card shows "Loui"; with no kid it shows no kid label.
4. Given a timed date at 14:30 Amsterdam, then "14:30" shows; given an all-day date no time shows.
5. Given status proposed, then a chip "Voorstel" shows; given confirmed, "Bevestigd"; a rejected date is not rendered.
6. Given a long title, then the title element has a 2-line clamp style and the full text in its `title` attribute.
7. Given today's date, then the card shows "Vandaag" and `data-today="true"`; given tomorrow, "Morgen"; any other day neither.
8. Given a multi-day date (end day after start), then the card shows "t/m" followed by the end day and month.
9. Given a card item (task) in the agenda with owner Dan, then an avatar "D" shows; for owner Unassigned an empty assign slot; date items never show an owner avatar.
10. Given a date with attend = true, then a chip "Ga ik" shows.
11. Given the Kalender tab, then it uses the same component (same `data-kind`, chip and block markup) as Overzicht.
12. Given the card, then its height with a 1-line title is at most 64px and with a 2-line title at most 80px on tablet width.

## UX / behaviour notes
Chips use short text; at phone width kid and status wrap below the title instead of truncating. Existing click behaviour of agenda items (if any) is unchanged. Today/tomorrow use the Amsterdam civil day already supplied by the server (`today`).

## Risks and assumptions
- Assumption: dates have no owner, so avatars apply to cards only (Decision log).
- Low risk; cheap check: render the fixture week with all kinds.

## Effort and sequencing
S. After HC-24 (needs the Overzicht pane). One slice: component + both tabs.

## Open questions
None.
