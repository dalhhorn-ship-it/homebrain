# UX review, 2026-11-30 — Improvements 1-4

> Part of [the UX review brief](ux-review-2026-11-30.md) (verdict, what works, PM instructions, not tested). Split to stay within the doc budget.

## 1. Taken opens on an empty board column on a phone — Major

- **Journey / screen:** 3, Taken tab. `390-taken-bord.png`, `390-taken-bord-col2.png`, `390-taken-with-concept.png` (390x844); same at 360.
- **Today (observed):** Tap "Taken". The default is "Bord" with the "Mijn taken" scope. The first column, "Triage", fills the whole screen and says "Leeg"; the parent's actual tasks are in "Te doen", one sideways swipe away, with only a sliver of the next column as a hint. The sub-bar is wider than the screen (792 px of controls in 390 px): "Bord / Lijst", "Kind", "Eigenaar", "Deadline" and "Klaar tonen" are off-screen with no scroll hint. Cards can only be moved by long-press (drag does not work on touch). Once a concept exists, a "Concepten" block permanently takes about a third of the screen below the board. The chosen view is forgotten on reload.
- **Proposed outcome:** On a phone, a parent who opens Taken sees their open tasks immediately, without swiping, and can reach the view switch and filters without discovering a hidden scroll.
- **Acceptance criteria:**
  - At widths under 700 px, opening Taken with at least one open task assigned to me shows that task in the first viewport without horizontal scrolling.
  - An empty column never fills the first viewport while other columns have cards.
  - The Bord/Lijst switch and the filter entry point are visible without scrolling the sub-bar at 360 px.
  - The chosen view survives a reload.
  - "Concepten" does not reduce the task area by more than one row when collapsed.
  - Tablet and laptop keep the board as it is today.
- **Effort:** M. No dependency. (The simplest route is "Lijst" as the phone default; whether the board is offered on phones at all is a question for the user, see section 4.)

## 2. + Plan and the other forms are unstyled and cramped — Major

- **Journey / screen:** 5 (+ Plan sheet), 2 (Controleren → "Aanpassen"), 6 (Loui's week picker), Meer → Automatisering. `390-plan-sheet.png`, `390-plan-type-verjaardag.png`, `360-plan.png`, `390-controleren-baddate.png`, `390-meer-louisweek.png`, `390-meer-automatisering.png`, `390-automatisering-open.png`.
- **Today (observed):** In "+ Plan" the labels and fields run together as one paragraph ("Titel [field] Soort / [select] Datum [field] Tot en / met (optioneel) ..."). Fields are browser-default grey boxes 23–28 px high; the measured font size is 15 px. "Opslaan" looks identical to "Annuleren", and there is a third way out ("Sluiten") below a second form. Choosing "Verjaardag" adds a "Voorbereiding" box whose task titles are cut off ("Cadeau kopen voor Verjaardag on"). The same raw styling appears in the Controleren edit form, the "Week van" date field, and the run row in Automatisering, which renders as a grey block and, when opened, collapses into a narrow vertical strip overlapping the details. By contrast, the task detail drawer in Taken *is* styled (`390-taken-inspector.png`), so the app is inconsistent with itself.
- *(Inference)* On the partner's iPhone, focusing any field under 16 px zooms the page in; not reproducible in Chromium.
- **Proposed outcome:** Every form in the app looks and behaves like the task detail drawer: one field per row with its label above, comfortable touch targets, one obvious primary action.
- **Acceptance criteria:**
  - In + Plan, Controleren edit and Loui's week, each label sits above its own full-width field at 360 px; no label shares a line with another field.
  - Every input, select and button in these forms is at least 44 px high.
  - Focusing a field on iOS Safari does not zoom the page.
  - + Plan has exactly one primary action, visually distinct, and one way to cancel.
  - Prep-task titles in "Voorbereiding" are fully readable (wrap or scroll within the field) at 360 px.
  - An Automatisering run row reads as a normal list row closed and as a readable report open, with no overlapping text at 360 px.
- **Effort:** M. No dependency; purely presentational.

## 3. The proposal banner leads to the wrong place, and proposals lack the context to judge them — Major

- **Journey / screen:** 2, Overzicht banner → Meer → Controleren. `390-meer.png`, `390-meer-controleren.png`, `390-controleren-baddate.png`.
- **Today (observed):**
  1. On Overzicht tap "2 voorstellen wachten op jouw check". The app shows the Meer menu (five buttons), not the queue. The parent has to guess that "Controleren" is the answer. Reproduced on every attempt.
  2. In the queue each item shows a title, "Onzeker, graag controleren", a raw date ("2026-12-03") and at most "Bron: mail". It does not show which child, what kind of item (deadline, test, study day), which mail, or what was uncertain. Two items with the same title cannot be told apart.
  3. "Aanpassen" asks for the date as typed text with the placeholder "JJJJ-MM-DD". Typing "3 december" and saving gives "Dat lukte niet. Controleer de invoer." with no hint which field or format.
  4. "Accepteren", "Aanpassen" and "Weggooien" look the same. "Weggooien" removes the item at once: no confirmation, no undo, and no place in the app to get it back.
  5. "Controleren" in the Meer menu shows no count.
- **Proposed outcome:** One tap from the banner puts the parent in front of the proposals, each of which carries enough context to accept or reject in a few seconds, and a wrong tap can be taken back.
- **Acceptance criteria:**
  - Tapping the Overzicht banner opens the Controleren list directly.
  - Each proposal shows: title, date in the app's normal format ("do 3 dec"), kind, child (when known), the source mail's subject or summary line, and the reason in plain Dutch.
  - The date is edited with a date picker; no format has to be typed.
  - A failed save names the field that is wrong.
  - "Accepteren" is the visually primary action; "Weggooien" is visually secondary.
  - After "Weggooien" the parent can undo for at least 5 seconds, or find the item again in a "weggegooid" list.
  - Meer → "Controleren" shows the number of open proposals.
- **Effort:** S for the banner link and count; M for the card content and edit form. The card content depends on what the review API already returns per item (source subject, kind, child); the architect should confirm.

## 4. The Kind / Eigenaar / Deadline filters in Taken do not open — Major

- **Journey / screen:** 3, Taken sub-bar. `390-taken-filter-kind.png`, `820-taken-filter-kind.png` (also reproduced at 1280).
- **Today (observed):** Tap "Kind" (or "Eigenaar", "Deadline"). Only a thin line appears under the chip; the menu is cut off by the sub-bar. A hit test on every menu item lands on the board underneath, so no option can be chosen. Reproduced at 390, 820 and 1280 px.
- **Proposed outcome:** A parent can narrow tasks to one child, one owner or a deadline range on any device.
- **Acceptance criteria:**
  - Tapping each of the three filters shows all its options fully visible at 360, 820 and 1280 px.
  - Choosing an option filters the list/board and the chip shows the choice with a clear way to remove it.
  - Tapping outside closes the menu.
- **Effort:** S. Best done together with improvement 1 (same sub-bar).
