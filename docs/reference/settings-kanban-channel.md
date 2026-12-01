# HC-51 Kanban column — code survey, risks, technical contract

> Companion to docs/specs/settings-kanban-channel.md (approved PRD). Moved here to keep the specs index under its token budget; content unchanged.

## What exists today (investigated)
Cards (`cards.type` = taak | oefenen | meenemen) are created in these places:
- **Mail triage** (`triage.ts:249-299`): item "card" gives a taak, "bring" a meenemen, a test date gives practice cards (oefenen, via `practiceMoments`, 3 per test). Also the Drive-drop taak (:249).
- **Practice top-up** (`practice-topup.ts:33`): oefenen cards, manual bearer endpoint only, never automatic.
- **+ Plan save** (`plan.ts:163`): the cards Dan ticks himself (templates include oefenen for a test).
- **Yearly rollover** (`rollover.ts:17`): the reminder "Bevestig nieuwe groepen" (taak, Dan).
- Moving a test only moves existing practice cards (`practice-move.ts`); it creates none.

Dates (Toetsen, Deadlines, Afspraken, ...) never create cards. The test or deadline itself stays in Kalender, Overzicht and the wall. So "toets deadlines blijven" is already true; the only thing to make optional is the practice cards. Wall/Weekmail already have their own Taken/Oefenen/Meenemen rows (they filter existing cards).

## Risks and assumptions
- A silently skipped mail item can lose information (e.g. a "meenemen"); mitigated by the skip count, and Taken/Meenemen can stay on. Riskiest assumption: Dan wants only Oefenen off; the other two switches are cheap by-products of the same column.
- Assumption: "toetsdeadlines" means the test date and deadlines, which create no cards, so no row-splitting is needed beyond Oefenen.
- `CHANNELS` grows to four: the 33-cell predicate test and the matrix fixtures become 44 cells.

**Effort**
S to M. One slice: core/channels (+kanban, applicable only for card rows), settings restore, gating in triage and top-up, UI column. No live migration.

## Technical contract
- Routes: ADR 0017 extended with channel id `kanban`: GET/PUT `/api/app/settings/channels` (`{row, channel: "kanban", enabled}`), POST `/api/app/settings/channels/restore`. Cells are keyed by channel id; the change log is the `audit` array (`{at, by, action, row, channel, old, new}`). `kanban` is the fourth channel after `weekmail`.
- Cells for the date rows and Schema in `kanban` are `applicable: false` (PUT answers 400); storage is `calendar_settings` with `calendar = 'kanban'`.
- Skip count: the triage run result (finish body, mail post bodies or GET `/api/app/runs`) carries the text "overgeslagen door instelling" together with the number of skipped items (3 for one test with Oefenen off).
- Practice top-up entry: POST `/api/automation/v1/practice-topup` with `{apply: true}`.
- "Card created by hand" is exercised through `store.createCard` (no HTTP route is named).
