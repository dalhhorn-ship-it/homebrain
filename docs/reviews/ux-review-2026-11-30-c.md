# UX review, 2026-11-30 — Improvements 9-11 and what to leave alone

> Part of [the UX review brief](ux-review-2026-11-30.md) (verdict, what works, PM instructions, not tested). Split to stay within the doc budget.

## 9. Schoolnieuws shows raw formatting and internal wording — Minor

- **Journey / screen:** 2, Overzicht → Schoolnieuws, Meer → Schoolnieuws, Meer → Automatisering. `390-overzicht-scroll-3.png`, `390-automatisering-open.png`.
- **Today (observed):** Summaries are one run-on paragraph with literal dashes ("- De schoolbibliotheek is weer open op dinsdag. - De Kinderboekenweek begint binnenkort. - Lees meer via [link verwijderd] Wat we ermee deden: Niets nieuws: 0 Dates, 0 Cards, 0 verwijderd omdat voorbij."). English internal words ("Dates", "Cards") appear in Dutch text, and "[link verwijderd]" reads like an error. Summaries have no subject or sender, so a parent cannot tell which mail one belongs to. The run report lists raw identifiers ("mail fx-import-001", "(low_confidence)").
- **Proposed outcome:** Each summary reads like a short Dutch note: which mail, three to five bullets, one line on what was done with it.
- **Acceptance criteria:**
  - Each summary shows the mail subject or sender and date as a heading.
  - Bullets render as a list, one per line.
  - The "Wat we ermee deden" line is visually separate and uses Dutch words ("2 data, 1 taak").
  - No "[link verwijderd]" placeholder is shown as sentence text.
  - The run report shows no internal codes in the default view.
- **Effort:** S (display) to M (if the summary text itself must change at the source). Dependency: whether mail subjects are stored.

## 10. Kalender on a phone: unreadable counts, hidden view switch, surprise sheet — Minor

- **Journey / screen:** 1, Kalender. `390-kalender.png`, `360-kalender.png`, `390-kalender-dec-day8.png`, `390-kalender-emptyday-opens-plan.png`, `390-kalender-week.png`.
- **Today (observed):** In the month grid the count badge sits directly beside the day number in the same size, so 1 December with one item reads "11" and 9 December with two reads "92". Nothing shows what kind of day it is (holiday, test, study day). The filter row is 721 px wide in a 390 px screen; "Maand / Week" is at the far right, off-screen, and the fifth chip is cut mid-word. Tapping an empty day immediately opens the + Plan sheet, so browsing days by tapping keeps throwing up a form. On 30 November the month view shows a nearly empty November while everything relevant is in the greyed-out last row. At 360x640 the selected day's list is below the fold. "Week" view on a phone is clear and readable.
- **Proposed outcome:** The phone calendar shows at a glance which days have something and what sort of thing, and tapping around never opens a form by accident.
- **Acceptance criteria:**
  - A day's marker cannot be misread as part of the date (for example dots or a coloured bar per kind, with the legend available).
  - Holidays and study days are distinguishable from tests and events in the grid without tapping.
  - Tapping an empty day selects it and offers "+ Plan op deze dag" as a button; it does not open the sheet by itself.
  - "Maand / Week" is visible without scrolling at 360 px.
  - When today is in the last week of a month, the upcoming days are shown at normal strength.
- **Effort:** S–M. Consider "Week" as the phone default (question for the user).

## 11. Touch targets, wording and small layout slips — Minor

- **Journey / screen:** global. `390-00-login.png`, `820-overzicht.png`, `390-taken-bord.png`, `390-meer-louisweek.png`.
- **Today (observed):**
  - Targets under 44 px: filter and scope chips 28 px high; "Mijn taken / Niet toegewezen" switch 28 px; "‹ Meer" 28 px; range arrows 32x32; "+" per column 32x32; "Wijs toe" 28 px; tick 36x36; owner button 32x32; search results 36 px; top-bar search and "+ Plan" 32 px high.
  - The login screen has no side padding (text touches the screen edge).
  - The phone search button shows "⌘K", a keyboard shortcut.
  - At 820 px the top bar wraps: the range label breaks over two lines and "+ Plan" becomes "+" above "Plan".
  - Wording: column "Triage" (elsewhere "Niet toegewezen"); calendar/plan option "Alleen app"; "Print week" (mixed); "Het volgende Claude-ronde zoekt de datum erbij" (should be "De volgende"; also names the tool rather than the outcome); "Weg" for discarding a concept; "Project (optioneel)" with no explanation.
  - Re-tapping the active "Meer" tab inside a section does not return to the Meer menu.
  - The + Plan sheet does not take keyboard focus, Tab moves to the page behind it, and Escape does not close it (Escape does close search).
  - There is no page heading (`h1`) on any screen for screen-reader users.
  - A strip about 50 px high above the tab bar is empty on every phone screen.
- **Proposed outcome:** Every control is comfortably tappable with a thumb, and labels use the family's words.
- **Acceptance criteria:**
  - Every interactive control at phone width has a tap area of at least 44x44 px (visual size may stay smaller).
  - The login screen has the standard side margin.
  - No keyboard-shortcut hint is shown on touch layouts.
  - At 768–900 px the top bar stays on one line.
  - The wording list above is agreed with the user and applied consistently.
  - Sheets trap focus, close on Escape and return focus to the opener.
- **Effort:** S–M. Fold the target sizes into improvements 1, 2 and 6 where they touch the same screens.

## Leave alone

- The dark visual language, type scale and kind icons: coherent and readable; do not restyle.
- Toetsen, search, the tablet/laptop Overzicht split and the tab bar: no changes proposed.
- The Automatisering report's *content* (Gelezen / Gemaakt / Weggelaten / Doorgestuurd / Kosten / Fouten) is the right content for its audience (Dan); only its layout and codes need work (improvements 2 and 9).
- A light theme: tokens exist but nothing switches to them. Not proposed now; raised as a question because a wall tablet in a bright kitchen is in scope.
