# Design: phone cockpit, part 2 (D, E)

Part of [the phone cockpit design](design.md).

## D. Calendar rows, removal and swipe
**Remove**: the "Markeer als goedgekeurd" / "Goedkeuring weghalen" button in `DateItem` and its `onApproval` prop and wiring in Calendar (all sizes, not only phone: Dan called it weird and the PRD's manual path is the one he rejects). Keep the "✓ Goedgekeurd" pill when `approvedAt` is set (from mail), the "Voorstel" button and the "Bevestigd" pill. Keep the server routes `/dates/:id/approve` and `unapprove` (a mail can still set them); only the UI goes. Tell the PM: this reverses part of HC-53 acceptance criteria; the spec must be amended.

**Swipe (phone, touch only; pointer on tablet/laptop unchanged)**:
| List | Swipe left | Swipe right |
|---|---|---|
| Kalender day list and Overzicht agenda (`DateItem`) | "Verwijderen" (red, `--warning`), only on deletable rows | none |
| Taken list and Overzicht Mijn taken (`TaskRow`) | "Verwijderen" | "Klaar" (green, `--clear`; "Terug naar open" on done rows) |
| Review/proposal rows | none (use the Controleren screen) | none |

Why: a date has no "done", so a right swipe would invent a meaning; a task has one. Delete is the only destructive action, so it is the only left action.

**Not deletable by swipe (no swipe, no delete action at all, row shows a lock-free normal look)**: Schema rows (`id` starts with `schedule:`, computed from a recurring entry; edit in Schema, a single day is skipped by an exception there), holidays and study days from the yearly school import (`kind` holiday and `study_day` with import source), multi-day items, and rows with `status "proposed"` (use Controleren to reject). Everything else (events, tests, deadlines, birthdays added by hand or by mail) can be deleted.

**Mechanics**: reveal follows the finger with resistance; threshold 96px (or a fast flick) to fully reveal the 96px action area, tap it to act. Full swipe beyond 55% of the row width commits the action immediately for "Klaar" only. Delete always needs the tap on the revealed "Verwijderen" button (no accidental one-gesture delete). Vertical scroll wins when the angle is more than 30 degrees off horizontal. Opening one row closes the other. Respect `prefers-reduced-motion` (no slide animation, the action appears at once).
**Undo, no confirm dialog**: the row leaves the list, a toast at the bottom (above the safe area, 8 seconds, `role="status"`): "'{title}' verwijderd" with "Ongedaan maken" (44px). "Klaar" shows "'{title}' afgevinkt" with the same undo. The toast stays while it is focused. Undo restores in the same place. Implementation hint: a Date delete is a soft delete (status `rejected` already hides it everywhere and keeps mail from recreating it); undo sets the previous status back. A Card delete needs the equivalent. There is no Date delete route today, so this is new server work (see Open questions).
**Non-swipe fallback (accessibility and desktop)**: tapping a row opens its detail sheet, which has "Verwijderen" (and for tasks "Klaar") as 44px buttons, same undo toast. The row also exposes the actions as an `aria-describedby` hint and, for screen readers, as custom actions (`aria-label="{title}, acties beschikbaar"`). Long-press (500 ms) opens the same sheet. Keyboard: focus the row, Delete key removes, Enter opens the sheet.

## E. DWS ("Day a Week School") colour
Token proposal (new, added to `tokens.json`, then built into `public/tokens.css`), teal because every other hue is taken by kid-1..5 or a status colour, and teal is the farthest from the kid hues and from the cyan `--advisory`:
- Day: `--dws: #0f766e` (5.5:1 on `--surface` white, 5.2:1 on `--bg`), `--dws-soft: #d8f1ee`, `--on-dws: #ffffff`. Text `--dws` on `--dws-soft` is about 4.6:1.
- Night: `--dws: #4fd1c0` (10:1 on `--bg`), `--dws-soft: #0d2a27` (text on soft about 7.9:1), `--on-dws: #0b0c0e`.
- Colour never works alone: the "DWS" text tag and a flag icon always accompany it.
Where it shows:
- **Kalender/Overzicht row**: left stripe 4px `--dws`, date block unchanged, a `Pill` "DWS" (soft background, `--dws` text) in the chips area; title "Day a Week School" plus the `KidTag` Loui. Calendar month grid: the day's marker uses the same teal dot with glyph "◆" kept for kind (`aria-label` "DWS").
- **Mijn week block**: the item's row gets a `--dws-soft` background, the left stripe `--dws`, and the label "DWS" in the type column where SCHOOL would be. On a DWS day, Loui's usual "School" row is not shown (it is replaced, not doubled). In print: black text with the word "DWS" in a bordered box (no colour needed).
- **Schema list**: a DWS entry is a row with the same stripe and "DWS" pill. The one-off dates (not weekly) are listed in a block "Op andere dagen naar DWS" as chips, one per date, so Dan sees which dates replace "School" (and a Loui "School" exception on that date).
Data note (for the architect): either a new Date kind `dws`, or Date kind `event` titled "Day a Week School" with a title match like `isSchoolTitle`. Recommendation: the title match first (no migration), a kind later if a second such school appears.

