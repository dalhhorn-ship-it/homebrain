# PRD: Triage catches near-duplicate tests and events

> Status: approved · 2026-12-01 · by user in chat ("ok ik volg je antwoorden", incl. recommended answers) · Owner: product-manager · Backlog: HC-55 (proposed; next after HC-53, re-checked in docs/BACKLOG.md)

## Problem
A class letter forwarded twice (incident 2026-12-01) created duplicate tests ("Topografie 'Groningen'" 7 Dec, "Engels song 5" 16 Dec). Copy 1 had kid Loui; copy 2 had no kid (unknown group "groep 6" vs known "Groep 6B"). The exact dedup key (`kind|title|start|kidId`) differs by kid, so both were created, each with its own practice cards. Same gap for: the same event with a time vs without, and slightly different wording ("Kerstviering" vs "Kerstvoorstelling groep 6"). Parents then see double items and double reminders.

## Goal and success measure
Parents never see a second copy of the same school item without being asked. Measure: re-forwarding the 2026-12-01 letter creates 0 new dates/cards and 1 review item per near-match; no exact-duplicate behaviour changes.

## Users and user stories
- As a parent, I want triage to ask "Lijkt op X, samenvoegen of apart houden?" instead of silently adding a second item, so the calendar stays clean and I stay in control.
- As a parent, I want merging to enrich the existing item (kid, time, notes) so I lose no information.

## Scope
**Matching rule (simple, explainable, no ML).** A new date/test is a near-duplicate of an existing non-deleted date when ALL hold:
- same calendar day (Europe/Amsterdam; multi-day: same start day);
- kid equal, OR either side has no kid;
- same kind, or test vs event (test vs test is the main case);
- titles are similar: normalised tokens (lowercase, no accents/punctuation, stopwords and group words like "groep 6" dropped) where the overlap coefficient (shared tokens / smaller token set) is >= 0.6 and at least 1 non-trivial shared token, OR one normalised title contains the other.
Exact dedup-key matches keep today's silent dedup (checked first).

**On a match:** no Date and no Cards are created yet. Store a pending proposal (the new item as extracted, plus the id of the existing one) and one review item, reason `possible_duplicate`, linking both: "Lijkt op X, samenvoegen of apart houden?".
- **Samenvoegen:** existing item keeps its values; only empty fields are filled (kid, time, notes, source link). Practice cards are created only if the existing test lacks them. No second Date.
- **Apart houden:** the new item is created as proposed, including practice cards and its usual flags. It is not re-flagged against that same existing item.
- **Reject/ignore of review item** = Apart houden is NOT implied; item stays open until decided (see UX notes).
- Run report gets a count "possible duplicates".
- Applies to dates/tests and their practice cards (cards follow their test). Idempotent: re-running the same mail adds no second review item for the same pair.

**Group normalisation (small, separate slice):** an unknown group such as "groep 6" resolves to the known group "Groep 6B" only when exactly one known group starts with that normalised name; otherwise it stays unknown (`unknown_group`).

## Non-goals
- Free-standing cards (taken/meenemen) and drive-drop cards: unchanged for v1.
- Matching across different days, or fuzzy matching beyond token overlap (no ML, no synonyms: "Kerstviering" vs "Kerstvoorstelling" matches only via the shared group/other tokens or containment, so may need manual handling).
- Auto-merging without asking. Merging already-created duplicates retroactively (cleanup of the 7 and 16 Dec items is manual).
- Changing the exact dedup key.

## Acceptance criteria
1. Given an existing test with kid Loui, when a mail yields the same test (same day, similar title) with no kid, then no Date or Cards are created and one open review item `possible_duplicate` links both.
2. Given an exact dedup-key match, when triage runs, then behaviour is unchanged (silent dedup, counted as duplicate, no review item).
3. Given same day and title but different known kids (Loui vs Mila), then the new item is created normally and no review item is made.
4. Given same title and kid but different days, then the new item is created normally.
5. Given an existing all-day item and a new item with a time, same day, kid and title, then a `possible_duplicate` review item is made.
6. Given titles with overlap coefficient below 0.6 and no containment, then no review item is made.
7. Given a test vs an event of similar title on the same day, then a review item is made; given a test vs a deadline-type kind, then none.
8. Given the review item, when the parent picks Samenvoegen, then the existing item gains the missing kid/time/notes/source link, keeps its non-empty values, no second Date exists, and practice cards exist exactly once.
9. Given the review item, when the parent picks Apart houden, then the new item and its practice cards are created, and re-running the same mail creates no further review item for that pair.
10. Given triage is re-run on the same mail while the review item is open, then no second review item and no second pending proposal are created.
11. Given a merged-away or kept-apart decision, then the run report counts "possible duplicates" separately from "duplicates".
12. Given the existing test has no practice cards (e.g. created without them) and Samenvoegen is chosen, then missing practice cards are created from the existing key; given they exist, none are added.
13. Given unknown group "groep 6" and exactly one known group "Groep 6B", then the item gets that group and kid resolution proceeds as for a known group; given two known 6x groups, it stays `unknown_group`.
14. Given the 2026-12-01 letter forwarded twice (fixture), then the second pass creates no duplicate Topografie or Engels items.

## UX / behaviour notes
- Review item in Controleren shows both items side by side (title, day, kid, time) with two actions: Samenvoegen / Apart houden. Dutch copy as in the proposal.
- Open pending proposals do not appear on wall, print, or in delivery until decided.
- If the existing item is deleted before the decision, Samenvoegen is unavailable and Apart houden creates the item.

## Risks and assumptions
- Riskiest: threshold 0.6 gives false merges or review noise. Mitigation: nothing merges without a click; build with a fixture of real mails and tune the number there; log the score on the review item.
- Assumption: a stored proposal is cheap to hold (payload on the review item).
- Group matching could mis-assign a kid; limited to a unique-prefix match and still flagged for review when low confidence.

## Effort and sequencing
M for matching + review item + two actions (value lane); S for the group-normalisation slice (separate item, can ship first as it fixes the root cause of the incident). Depends on existing review accept/edit/reject flow.

## Open questions
1. Threshold 0.6 and "test vs event only, not other kinds": OK? (recommended: yes, tune on fixtures.)
2. Should a long-unanswered review item time out into Apart houden? (recommended: no.)
3. Ship the group-normalisation slice first, as its own backlog id? (recommended: yes.)
