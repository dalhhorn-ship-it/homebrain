# Design: Parent OS on the phone ("cockpit"), 2026-12-05

Scope: phone only (<744px) unless stated. Tablet/laptop, print and wall stay as they are. All tokens exist in `public/tokens.css` except `--dws*` (new). Components named are the existing ones (`TabFrame`, `Pill`, `KidTag`, `DateItem`, `TaskRow`, `NewsStrip`, `Empty`, `.btn slim`, `.seg`). Touch targets are at least 44x44 px everywhere.

## Critique (what Dan sees, and why)
- Overzicht opens with a 14-day agenda. Of the 8 rows in the fold, 4 are the same recurring "BSO ... middag" rows from Schema. The question "what needs me today?" has no answer in the first screen. Tasks hide behind a jump link; news is at the very bottom.
- The "Menu" pill is a floating thing at the bottom-left, the only control there. It covers the last list row, and it is far from the title, search and "+ Plan".
- Mijn week on phone keeps the wall's 7-column grid. Blocks show "B..." and "SCHOOL" cut off and the week can only be read by scrolling sideways.
- The calendar row has a button "Markeer als goedgekeurd" on every row. It is noise, and the badge from the mail ("✓ Goedgekeurd") already says what matters.
- Nothing can be removed from a phone; there are no gestures at all.

## A. Overzicht on phone: a cockpit
Order, top to bottom, one column, 16px side padding, 12px gap between blocks. Each block is a card (`--surface-raised`, `--radius-lg`) with an h2 and a count. A block with nothing to show is hidden (except Vandaag, which always shows).

1. **Vandaag** (h2 "Vandaag", date on the right, e.g. "za 5 dec"). One line per item, grouped per kid with the `KidTag` as group label: time (mono), title, kind icon. Source: `data.dates` where `day === today` (multi-day items included), plus `data.today` for "now". Recurring Schema rows ("BSO ... middag") show here as one compact line per kid, and nowhere else on the page. Empty: "Niets gepland vandaag." (`Empty`, no action).
2. **Morgen** (h2 "Morgen", same row format, max 5 rows then "Bekijk alles in Kalender" link). Hidden when empty.
3. **Jouw aandacht** (h2 "Jouw aandacht", count pill). Rows, each a full-width 48px button with a chevron, only those with count > 0:
   - "{n} voorstel(len) wachten op jouw check" (`Pill caution`) opens Controleren (`onOpenReview`). Moved here from the sub-bar.
   - "{n} taak/taken te laat" (`Pill warning`): `myCards` with `due < today`. Opens Taken.
   - "{n} taak/taken voor vandaag of morgen" (`Pill beacon`): `myCards` with `due` today or tomorrow.
   - "Toets over {n} dag(en): {title}" for the nearest test in `dates` (`kind === "test"`) or `card.testDay` in the next 7 days; one row per kid at most 2 rows. Opens Kalender on that day.
   - "{n} niet toegewezen" (`Pill caution`): `unassigned`. Opens Taken, tab Niet toegewezen.
   All clear: one line "Alles onder controle." with the `✓` icon (`--clear`).
4. **Mijn taken** (h2 "Mijn taken (4)"): first 4 `TaskRow`s with the existing tick, then "Alle taken ({n})" button. The segmented "Niet toegewezen" toggle is dropped on phone (it is in Jouw aandacht). Empty: existing "Je hebt niets open staan."
5. **Schoolnieuws ({n})**: the existing `NewsStrip`, collapsed by default on phone (even with news), because the count is the cockpit signal. Header is the 48px toggle.
6. **Agenda** (h2 "Komende afspraken"): compact list for day+2 to the end of the range, grouped by a week sub-header, without the recurring Schema rows (`id` starts with `schedule:`). Uses `DateItem` unchanged, minus the approval button (D). Shown 8 rows, then "Toon meer" (loads the rest; "Open Kalender" link below).

Moves away: the range switcher "< ma 30 nov - zo 13 dec >" leaves the Overzicht sub-bar on phone (the cockpit is about now; the range lives in Kalender). The sub-bar's review button and the "Mijn taken (4) ↓" jump button are removed (replaced by blocks 3 and 4).
States: loading = 3 skeleton cards in the same order; error = one card "Kon het overzicht niet laden." with "Opnieuw proberen" (reload); offline = the last data with the existing stale notice.
Needs no new data: every block is derived from `Overview` (`dates`, `myCards`, `unassigned`, `news`, `reviewCount`, `reviewDateIds`, `today`). "Overdue" and "tests" are computed in the view.
Tablet/laptop: unchanged (agenda left, tasks and news right). The new blocks are phone-only via the same CSS breakpoint as the old `task-jump`.

## B. Top bar on phone
- Left to right: hamburger (44x44, icon "☰", `aria-label="Menu"`, `aria-expanded`, `aria-controls="phone-menu-panel"`), section name as the title (h1-level text, truncates with ellipsis, e.g. "Mijn week"), flexible space, search icon (44x44, `aria-label="Zoeken"`), "+ Plan" (primary button, 44px high).
- The bottom pill is removed completely; nothing is fixed at the bottom. Bottom padding of the page drops back to the safe area inset. The pill's "current section" text is now the title.
- Panel and behaviour stay as criteria 15-17: the panel opens under the top bar (anchored left, full width minus 16px, max 8 rows of 48px), focus goes to the current row, focus trap, Escape and Back close it, tap outside closes it, focus returns to the hamburger, current row has `aria-current="page"`. Opening and closing shifts nothing in the page.
- The top bar is sticky. The range switcher (Kalender, Mijn week) moves to a second sticky line only on screens that have one; on Overzicht there is none.
- Recommendation for the builder: keep `PhoneMenuPanel` as is and change only `PhoneMenu`'s button and its CSS position; update `phone-nav.testkit.ts` only if the button's label changes (it does not).

## C. Mijn week on phone: day by day
- Replace the 7-column grid below 744px with a vertical list. No horizontal scroll at 360px width and up. Print, wall and the tablet grid are untouched.
- Top: kid filter chips (Edial / Loui / Allebei, 44px, `aria-pressed`) and one row "<  Week 49  >" with "Vandaag" (three 44px buttons) and the date range as plain text. "Afdrukken (A4)" becomes a small text button at the very bottom of the page with the existing print hint underneath (it is not a phone job).
- One **day card** per day, Monday to Sunday, in order. Header: "Ma 30 nov" (bold), "Vandaag" pill on today. Today's card is expanded and scrolled into view on load. Other days are expanded too (Dan wants to scroll top to bottom, no accordions). Empty weekend days collapse to one line "Za 6 dec  Niets gepland".
- Inside a day card: one block per kid with a kid-coloured left stripe and name (`KidTag`). Under it one row per item: time or part of day (mono, 56px column), title (wraps, no truncation, 2 lines max then full on tap), and the type label as text next to the icon (SCHOOL, BSO, SPORT, TOETS, MEENEMEN), so meaning is not carried by colour alone. Items with "meenemen" show last with a bag icon.
- Tasks panel ("Taken deze week") comes after Sunday, same as the wall's tasks area: per kid "Edial  0 / 1 klaar", rows with a 44px checkbox. Empty: "Geen taken deze week."
- States: loading = 3 skeleton day cards; error = "Kon de week niet laden." + "Opnieuw proberen"; free day = one line "Vrij" with holiday name if a holiday.
- Accessibility: each day card is a `section` with `aria-labelledby` its header; the list order is the reading order.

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

## Open questions for Dan
1. Overzicht on phone: is it right to hide the 14-day range switcher there (the Kalender keeps it)?
2. Swipe-delete on a date: should it be allowed on dates that came by mail (they could return with the next mail unless the app remembers the deletion; we plan to remember it)?
3. Should "Klaar" by swiping also exist for tests/deadlines in the agenda, or only for tasks (our choice)?
4. DWS: which dates are known now, and does Loui's normal school stop on those days (so his "School" row is replaced)?
5. Is teal OK for DWS, or does Loui's kid colour (purple) clash with it?

## Recommendation per area
- A: build the cockpit blocks 1-4 first (they are pure view work on existing data); block 6 is the old agenda trimmed.
- B: do now, it is a small change to `PhoneMenu` and CSS; criteria 15-17 stay green.
- C: do now, phone-only render of the same week model; no data change.
- D: remove the approval button now; build swipe in two steps (tasks first, they have tick already, then dates with a new soft-delete route); the detail-sheet fallback ships with the first step.
- E: add the token and the title-match now; show in all three places in one change so the colour is consistent.
