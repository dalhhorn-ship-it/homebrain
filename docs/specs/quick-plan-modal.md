# PRD: Quick plan modal (grid, inline validation, instant Dutch parsing)

> Status: approved · 2026-11-30 · by user in chat ("Ok", open questions on their recommended defaults) · Owner: product-manager · Backlog: M5 / HC-29 · Source: Dan's spec 2026-11-30

## Problem
The "Plannen" (+ Plan) modal (src/features/plan/ui/index.tsx) is a long, single-column form: all fields always show, "Sluiten" sits at the bottom, and failure shows one generic banner ("Opslaan is niet gelukt. Controleer titel, datum en kind.") that names no field and says "kind" where the form says "Voor wie". The quick-note field ("Of schrijf het kort op") sits at the bottom, mentions "Claude-ronde" jargon and only saves a concept to be dated later. A live bug (D1 rejected empty optional fields, so Opslaan failed with the generic banner) was fixed separately on 2026-11-30; it showed how little the user learns from a failure.

## Goal and success measure
Planning an item takes one typed line plus one tap, and a failure says exactly what to fix. Measure: from open to saved in under 10 s for "Zaterdag 14:00 naar oma"; zero generic-banner failures for field errors.

## Users and user stories
- As Dan, I want to type a short sentence and see the fields fill so I only confirm.
- As Dan, I want only Titel, Datum and Voor wie by default so the modal stays short.
- As Dan, I want the error under the field that is wrong, in the form's own words.

## Scope
1. Layout: labels above inputs; 2-column grid for Datum + Tijd and Soort + Voor wie (single column on narrow screens). Default visible: Titel, Datum, Voor wie (plus Soort). Behind a "Meer opties" toggle (aria-expanded): Tot en met, Tijd, Agenda, Project. Opslaan primary, no Annuleren button (decision 2026-11-30: HC-33 requires exactly one close control), bottom "Sluiten" removed, top-right x button (aria-label "Sluiten") is the only close control, Esc closes.
2. Inline validation: failing field gets red border, aria-invalid="true", helper text linked by aria-describedby. Copy uses form labels ("Kies bij Voor wie een persoon"). Server 400 field errors map to fields. Non-field server or network errors show one short message next to the buttons; form values are kept.
3. Smart input bar at top (optional), placeholder "Typ bijv. 'Zaterdag 14:00 naar oma' om automatisch in te vullen". Local, deterministic Dutch parser runs on every input and fills the fields below. Nothing saves until Opslaan. Unparsed text stays as Titel.

Parser rules (v1): weekday names (next occurrence, today counts only if time is still ahead); vandaag, morgen, overmorgen; "volgende week" (+ weekday = that weekday next week, alone = Monday next week); dates "5 dec", "5 december", "05-12", "5/12" (next future occurrence); times "14:00", "14.00", "14u", "14u30"; "half 3" = 14:30 (Dutch half = half hour before; 12-hour reading, hours 1-6 map to afternoon, 7-11 ambiguous stays as written, e.g. half 8 = 07:30 is not auto-assumed to pm; stated assumption); kid names (from the configured people list, currently Loui, Edial) set Voor wie; keywords toets, verjaardag, studiedag set Soort. Recognised tokens are removed from Titel.
A field the user edited by hand is not overwritten by later parsing.

## Non-goals
- No LLM call from the browser (privacy, cost). Parsing is local only.
- No recurrence, no ranges ("van 3 tot 5 dec"), no English input.
- No change to the API data model or the Agenda/Project semantics.

## Acceptance criteria
1. Given the modal opens, then only Titel, Datum, Voor wie, Soort are visible; Tot en met, Tijd, Agenda, Project are hidden until "Meer opties" is toggled (aria-expanded flips).
2. Given the modal is open, then labels precede inputs in DOM order, Datum+Tijd and Soort+Voor wie share a grid row, Opslaan has the primary class, no Annuleren button exists (decision 2026-11-30), no button with text "Sluiten" exists at the bottom, and a top-right button has aria-label "Sluiten".
3. Given the modal is open, when Esc is pressed or x is clicked, then it closes without saving.
4. Given Titel is empty, when Opslaan is pressed, then Titel has aria-invalid="true", aria-describedby points to a helper element with specific text, no generic banner renders, and no request is sent.
5. Given no Voor wie is chosen, then the error text contains "Voor wie" and not "kind".
6. Given the API returns 400 with a field error for a field, then that field shows the mapped message; given a 500 or network failure, then one message appears next to the buttons and all inputs keep their values.
7. Given today is a known date and input "morgen 14:00 Loui toets", then Datum = tomorrow, Tijd = 14:00, Voor wie = Loui, Soort = toets, Titel = "" or the remainder; Tijd's "Meer opties" is auto-opened.
8. Given input "half 3" then Tijd = 14:30; "14u" then 14:00; "5 dec" then the next 5 December; "volgende week dinsdag" then the Tuesday of next week.
9. Given input "iets met oma", then Titel = "iets met oma" and no other field changes.
10. Given the user manually set Datum, when the smart input changes, then Datum is unchanged.
11. Given fields are auto-filled, then no create request is sent until Opslaan is pressed.
12. The text "Claude-ronde" no longer appears in the modal. Parser has unit tests with a fixed clock; UI tests cover criteria 1-6.

## UX / behaviour notes
Focus lands in the smart input on open. Fields filled by the parser get a subtle "ingevuld" highlight so the user sees what changed. Helper text appears on submit and clears on edit of that field.

## Risks and assumptions
Riskiest: Dutch time ambiguity ("half 3", 7-11 am/pm) fills a wrong value silently. Mitigation: parser output is only a suggestion, highlighted, and shown in the visible fields; ambiguous hours are left as typed (24h). Assumption: kid names come from the existing people list, not hard-coded.

## Effort and sequencing
M. Slice 1 (S): layout, Meer opties, buttons, Esc. Slice 2 (S): inline validation and 400 mapping. Slice 3 (M): parser and smart bar. Technical foundation: none; value lane. Slice 1 first (cheapest, visible).

## Open questions
1. Existing "Bewaar als concept" flow (free text saved for a later Claude round, shown in the Concepten tab): keep or remove? Default: remove the button from the modal (the smart bar replaces it), keep the Concepten list and server route so existing drafts still show. Revisit later.
2. "half 3": 14:30 assumed (12-hour, afternoon for 1-6). OK, or should it stay unparsed when no am/pm cue? Default: 14:30 for hours 1-6, leave 7-11 unparsed.
3. Should the smart bar parse run on every keystroke (default) or on blur/Enter?
