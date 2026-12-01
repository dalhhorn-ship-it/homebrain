# Design: possible_duplicate review item (HC-51)

Scope: one new card variant in Controleren (`src/features/review/ui/index.tsx`, `Row`) plus one line in the run report (`RunRow` in `src/features/runs/ui/index.tsx`). No new tokens, no new pages. Reuses `review-row`, `review-facts`, `btn`, `btn primary`, `form-actions`, `muted`, `Pill`, `Sheet`, the `onNotice` undo pattern.

## Brief (condensed)
User: parent on phone (mostly) or iPad, clearing Controleren in a minute. Job: decide in one tap whether a forwarded item is the same as one already on the calendar. Success: decision without opening anything else; no information lost; no double reminders.

## Card (Row variant, shown when `item.reason === "possible_duplicate"`)
Replaces the normal fact block and the Accepteren/Aanpassen/Weggooien row. Order:
1. Question as `<strong>`: "Lijkt op ‘Topografie ‘Groningen’’: samenvoegen of apart houden?" (X = existing title, truncated with ellipsis at 2 lines, full text in accessible name).
2. Comparison, a 3-column table (`<table class="dup-compare">`, row headers = field): columns "Al in agenda" and "Nieuw in mail". Rows: Titel, Dag, Tijd, Kind, Bron. Empty value shows "-" plus the visually-hidden text "leeg". Existing values never change in a merge, so the left column is the "keeps" side.
3. Differing rows: marked with a text badge "Verschilt" (`Pill`, tone advisory) in the row header cell and bold value on the side that holds data; never colour alone. Identical rows show no badge. A field empty on one side only is badged "Vult aan" instead (it is what Samenvoegen will fill).
4. Preview line (`muted`): "Vult aan: kind Loui, tijd 19:00" (only fields that are empty on the existing item and present on the new one: kind, tijd, notitie, bron; join with ", "). If nothing is filled: "Er valt niets aan te vullen; het nieuwe item wordt weggelaten." If the existing practice cards are missing: add "oefenkaarten".
5. Source link (existing `item.mail` link).
6. Actions (`form-actions`): **Samenvoegen** (`btn primary`) and **Apart houden** (`btn`). No Aanpassen (editing a proposal of this type is out of scope), no Weggooien (undecided is not discarded; PRD: ignore never implies a decision).

Recommended primary: Samenvoegen. Reason: a match needs same day, compatible kid and similar title, so "same item" is the likely case; a merge loses nothing (only empties are filled) and keeps the calendar clean. Apart houden is the explicit exception. Trade-off: a false merge hides a genuinely different item, mitigated by the undo and by the preview line.

Not shown: score (log only), reason code (the reasonLabel for this reason is not rendered, the question replaces it).

## Behaviour and undo
Consistent with Weggooien: the card disappears at once, a notice offers "Ongedaan maken" for `UNDO_MS`, and the POST is only sent when the window passes (or a newer notice replaces it). Undo just restores the card; nothing changed on the server. Notices: "Samengevoegd met ‘X’" and "Apart gehouden". Leaving the screen inside the window cancels (item stays), same as today. Reason for undo here: both actions create or change data, unlike Accepteren which is immediate; the pattern already exists so cost is low.

## Layout
- Phone (<720px, per existing breakpoints in `public/tokens.css`): comparison table stays 3 columns but values wrap; label column narrow; buttons stack full width, Samenvoegen first (min height 44px).
- iPad portrait/landscape: same card inside the Meer column; table gets room (no truncation), buttons inline right-aligned in `form-actions`. Not hover dependent. Split View narrow = phone layout.
- Keyboard: Tab order question > link > Samenvoegen > Apart houden; visible focus from existing `.btn`.

## States
- Default: above. Pending decision stays until clicked, no timeout.
- Busy: both buttons `disabled` while the POST runs (after undo window).
- Error: existing `ErrorNote` "Dat lukte niet. Controleer de invoer." and the card returns (existing `unhide`).
- Existing item deleted (`targetMissing`): left column replaced by "Het bijbehorende item bestaat niet meer."; Samenvoegen not rendered; Apart houden becomes `btn primary` and label stays.
- Already decided elsewhere / stale: queue reload removes it; if focused: existing "Voor dit voorstel valt niets meer te controleren."
- Empty queue: existing "Niets te controleren. Alles is bijgewerkt."
- Loading: existing `Loading`.

## Run report (Meer > Automatisering)
In the "Gemaakt" `dd`, after "te controleren": `, N mogelijke dubbelingen` (singular "1 mogelijke dubbeling"), shown only when N > 0, separate from the existing duplicates count. Items list titles are unchanged.

## Accessible names
- Card `<li>` gets `aria-label="Mogelijke dubbeling: ‘<nieuwe titel>’ lijkt op ‘<bestaande titel>’"`.
- Table `<caption class="sr-only">Vergelijking tussen het bestaande en het nieuwe item</caption>`; column headers `scope="col"`, row headers `scope="row"`.
- Buttons: "Samenvoegen" with `aria-label="Samenvoegen met ‘X’"`; "Apart houden" with `aria-label="Apart houden: ‘<nieuwe titel>’ toevoegen"`.
- Notices use the existing `role="status"` region. Badge text is real text, so "Verschilt" / "Vult aan" is read.
- Contrast: tokens only; flagged: check `Pill` advisory text contrast >= 4.5:1 on card background.

## Labels (exact, builder and tests)
- Question: `Lijkt op ‘{bestaand}’: samenvoegen of apart houden?`
- Buttons: `Samenvoegen`, `Apart houden`
- Column headers: `Al in agenda`, `Nieuw in mail`
- Row headers: `Titel`, `Dag`, `Tijd`, `Kind`, `Bron`
- Badges: `Verschilt`, `Vult aan`; empty value: `-`
- Preview: `Vult aan: kind Loui, tijd 19:00` / `Er valt niets aan te vullen; het nieuwe item wordt weggelaten.`
- Notices: `Samengevoegd met ‘{bestaand}’`, `Apart gehouden`, action `Ongedaan maken`
- Existing deleted: `Het bijbehorende item bestaat niet meer.`
- Run report: `{N} mogelijke dubbelingen` / `1 mogelijke dubbeling`
- Code word for `plain()`: `possible_duplicate` -> `mogelijke dubbeling`

## For the architect
1. Where is the pending proposal stored? Assumed: payload on the review item (PRD). Needs: new item as extracted, existing id, score, and a pair key for idempotency (AC 10).
2. Review-item payload the UI needs (so the card renders without extra fetches): `existing {id, title, start, hasTime, kidId, source, notes?, hasPracticeCards}`, `proposed {title, start, hasTime, kidId, source, notes?}`, `fill: string[]` (fields Samenvoegen will fill, computed server-side so preview and merge cannot disagree), `targetMissing`.
3. Endpoints: assumed `POST /review/:id/merge` and `/review/:id/keep-apart`, idempotent; accept/discard must not apply to this reason (or map to nothing).
4. Does the `/review` list item type carry a `reason` code (not only `reasonLabel`)? Card variant keys on it.
5. Run view: add `made.possibleDuplicates` to `RunView`; confirm it is counted separately from duplicates.
6. Dates with time vs all-day: is "hasTime" derivable from `start`, or a field?
7. Wall/print/delivery exclusion of pending proposals: confirm nothing is created before the decision (AC 1).

## Build check and architect decision
See [build-check.md](build-check.md) and [architect-decision.md](architect-decision.md) (ADR 0020).
