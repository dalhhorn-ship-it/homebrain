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

## Build check
> 2026-12-01 · code review only (no browser). Checked `src/features/review/ui/index.tsx`, `public/app.css`, `src/features/runs/ui/index.tsx:33`. Matches design: labels, badges, preview text and fill words, Samenvoegen primary, undo via `defer`, targetMissing variant, aria-labels, caption/scopes, run-report singular/plural, advisory Pill contrast (tokens OK in both themes).

| # | Sev | Where | Deviation | Fix |
|---|-----|-------|-----------|-----|
| 1 | major | `review/ui/index.tsx:98` | If a `possible_duplicate` entry arrives without `duplicate`, it falls back to `ReviewRow` (Accepteren/Aanpassen/Weggooien). Server rejects accept-without-decision and discard (400), so the user gets a dead-end card with an error. | Render `DuplicateCard` on `reason` alone; when `duplicate` is missing show the targetMissing variant (only Apart houden, primary), or hide the card and log. |
| 2 | minor | `app.css:266` | Phone: buttons share one row (`flex:1`, wrap) instead of stacked full width, Samenvoegen first. With long aria/visible labels at 320px this may wrap unevenly. | `[data-layout="phone"] .review-row .form-actions { flex-direction: column }` with `.btn { width: 100% }`. |
| 3 | minor | `index.tsx:47-54,77-79` | Bold value on the differing side not implemented (only badge). Design asked for badge plus bold. | Add `class="dup-new"` (font-weight 600) to the `td` whose row has a badge and which holds data. |
| 4 | minor | `index.tsx:71` | Header corner is an empty `<td />`; screen readers announce an empty cell. | Use `<th scope="col"><span class="sr-only">Veld</span></th>`. |
| 5 | minor | `index.tsx:54` | "Verschilt" only when both sides have data. A field filled in the agenda but empty in the mail shows no badge, though values differ. Matches the design text, but the table then looks identical for that row. | Accept (merge ignores it), or badge "Verschilt" here; decide with the PM. |
| 6 | nit | `index.tsx:65` | Inline `display:block` removes the flex gap of `.review-row` (app.css:274); spacing relies on table margin. | Drop the inline style, use the flex column. |
| 7 | nit | `index.tsx:67` | Question not clamped to 2 lines with ellipsis (design). | `.dup-q { display:-webkit-box; -webkit-line-clamp:2; overflow:hidden }` plus `title`. |
| 8 | nit | `app.css:273` | Buttons left-aligned on iPad; design said right-aligned. | Leave (matches other review cards) and update the design line. |
| 9 | nit | `index.tsx:36` | `Bron` shows "Schoolmail" for any ref, so differing sources never show. | Fine for v1; map the source kind if mail vs plan ever matters. |

## Architect decision
> 2026-12-01 · rigor L3 · ADR 0020 (proposal stored on the review item)

1. **Storage.** Migration `0029_review_payload.sql`: `ALTER TABLE review_items ADD COLUMN payload TEXT;` (nullable JSON, only this reason uses it). No new table. Review item: `target_type='date'`, `target_id` = existing Date id, `reason='possible_duplicate'`, `confidence` = score (logged, not shown). Payload: `{ pairKey, score, proposed: { title, kind, start, end, allDay, kidId, notes, attend, visibility, confidence, source: {kind, ref, rfcId}, group }, decision?: "merge"|"apart" }`. The `state` CHECK is not touched: both decisions set `approved`; which one is in `payload.decision`.
2. **Card payload (`GET /review`).** `ReviewEntry` already carries `reason` (code) and `targetMissing`; add optional `duplicate: { existing: {id, title, start, hasTime, kidId, source, notes, hasPracticeCards} | null, proposed: {title, start, hasTime, kidId, source, notes}, fill: ("kind"|"tijd"|"notitie"|"bron"|"oefenkaarten")[] }`, built in `entry()`. `fill` comes from one pure function `mergeFill(existing, proposed)` used by both the list and the merge, so preview and result cannot disagree.
3. **Endpoints.** Reuse `POST /review/:id/accept`; extend `acceptBody` with `decision: "merge"|"apart"` (required for this reason, rejected with 400 for any other; `edit` not allowed with it). Existing `claim`/`reopen` gives idempotency: a second POST on a decided item returns 404, the UI reloads. `merge` with `targetMissing` returns 400. `POST /review/:id/discard` returns 400 for this reason (ignoring never decides). `deleteDate` must skip open `possible_duplicate` items (today it rejects all open items on the Date), so a deleted existing item leaves Apart houden available.
4. **Merge.** `updateDate` fills only empty fields (kid; time: all-day existing + timed proposed sets `start` and `all_day=0`; notes), `addSourceLink` for the mail, practice cards via `practiceMoments` + `practiceKey(existing.dedup_key, i)` only when the test has none. Move `practiceKey`/`practiceTitle` from triage domain to `src/core/practice.ts` so review does not import triage. **Apart:** `store.createDate` from `payload.proposed` plus practice cards and its usual flags, same code path as triage (extract a small `createProposedDate` helper in core used by both).
5. **Idempotency (AC 9, 10).** `pairKey = existingId + "|" + dedupKey(proposed)`. Triage order per date item: (a) exact dedup key exists -> today's path, unchanged; (b) near-match scan over same-day, non-rejected Dates; for the best match look up any review item (any state) with `reason='possible_duplicate' AND json_extract(payload,'$.pairKey')=?`: open or `merge` -> skip, count as `duplicates`; `apart` -> fall through to `createDate` (which then dedups exactly); none -> create review item, no Date, no Cards. Triage runs are sequential, so no unique index needed.
6. **Run report.** New `res.possibleDuplicates`, stored as `counts.possibleDuplicates`, exposed as `made.possibleDuplicates`. Counted only when a new review item is created; not added to `review` nor to `duplicates` (AC 11). The "what we did" line stays as is.
7. **All-day vs timed.** Derived, no new field. Existing: `dates.all_day`. Proposed: `allDay` stored in payload (`!r.time`), identical to how triage sets it today; `hasTime = !allDay`. Same day via `startDateOf()`.
8. **Matching.** Pure `nearMatch(a, b): number | null` (score or null) plus `titleTokens()` in `src/core/dedup.ts`, next to `dedupKey`; stopwords and group words are a const list there. Kind rule: test/test, event/event, test/event only. Unit-tested table-driven, plus the 2026-12-01 fixture (AC 14).
9. **HC-52 group prefix.** In `store.resolveGroup` (`src/core/store.ts`), after the exact loop: pure `prefixGroup(tag, names): string | null` in `src/core/groups.ts` returns the one known group whose `normaliseGroup` starts with the normalised tag, else null. No extra flag when resolved. Also applies to review edits (`kidFrom`), which is wanted.
10. **Exclusion (AC 1, UX).** Nothing is created before the decision, so wall, print and delivery need no change.

**Tests.** Unit: `nearMatch`, `prefixGroup`, `mergeFill` (fast, pure). Integration (existing D1 test harness): triage on fixture mails (AC 1-7, 10, 14), review accept merge/apart/discard/deleted-target (AC 8, 9, 12), run counts (AC 11). UI: card variant + undo in `review/ui`.
**Order.** HC-52 first (S, root cause). HC-51: matcher + migration + triage branch, then review merge/apart + card, then run-report line.
**Risk.** Threshold 0.6 tuned on the fixture only; score is logged in `confidence` for later tuning.
