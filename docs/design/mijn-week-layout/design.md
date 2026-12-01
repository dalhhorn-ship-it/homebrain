# Design: Mijn week layout (HC-51)

Scope: `src/features/my-week/ui/section.tsx`, `board.tsx`, `public/board.css`. Target 1024x768 landscape, viewport about 690px high in Safari. Tokens come from `public/tokens.css`; **new** tokens are marked NEW. The brief's white wireframe was not attached, so everything here is derived from its text.

**Wall conflict.** `board.tsx` and `board.css` are shared with the wall (`public/wall.js`), and a parity test pins the visible text. Scope every change below to `.board.app`, a modifier class added by `Board` in the parent app only. Do not touch the wall classes.

## 1. Light mode toggle (HC-50 already exists)
Light/Dark/Systeem exists today as the Thema chips in Meer. HC-51 adds a second control for the **same** `setTheme()` and `localStorage["theme"]`. Do not add a new store. Subscribe with `onThemeChange` so both controls stay in sync.
- Control: a 3-segment `.seg` group, "Systeem | Licht | Donker", labels from `THEME_CHOICES`. Each segment shows an icon (monitor, sun, moon, 16px) plus a visible label at 1024px. At phone width show icons only, with `aria-label`.
- Segment: min 44x44 touch target (`--control-touch`), `aria-pressed` on the active one (same as Thema), active = `--surface-hover` fill, weight 600 and a leading check or inset 2px underline (not colour alone; see ux-review #1).
- aria: `role="group" aria-label="Thema"`. A segmented control was chosen over a single icon button because the button would cycle three states and hide "Systeem".
- Day tokens already exist (`[data-theme="day"]`): page `--bg` #f5f6f8, cards `--surface-raised` #fff, text `--ink` #15161a, secondary `--ink-muted`, borders `--line` / `--line-strong`. Keep these. The brief wants "white": use `--surface` for the board panel and do **not** change `--bg`.
- Badge tints (NEW, day only, night keeps the current outline badge). Badge text is always `--ink` (about 15:1), so the tint is decoration and the text carries the meaning.

| Tag | Badge bg (NEW) | Left bar (existing) |
|---|---|---|
| SCHOOL | `--tag-school-soft` #e6f0fb | `--kid-1` |
| BSO | `--tag-bso-soft` #eaf3dc | `--kid-4` |
| SPORT | `--tag-sport-soft` #f3eadf | `--kid-5` |

Badge border `1px solid var(--line)`. Existing Toets/Event stay as they are, with `--caution-soft` / `--surface-inset`.
- Print is unaffected (always light, ux-review #11).

## 2. Chronological order (data fix, not UI)
Root cause: `my-week.ts:62-63` (`byStart`) puts blocks with `start === null` **first**. A dayPart item that has no start therefore beats 08:30 School.
- New rule: sort key = start, null last. Within null, all-day first, then dayPart Ochtend < Middag < Avond (the order of `dayPart`), then title.
- Show `start–end` (en dash) whenever both exist. Today `compact` mode shows only the start in Allebei; change this to the range. A block with a start only shows `08:30`. A block with no start shows a part label ("Middag") in the time line, so every card has a line 1.
- The wall uses the same domain, so it gets the fix too (intended). Update the wall parity test.

## 3. Activity card (vertical stack, `.board.app .block`)
```
+-+----------------+
|#| 08:30-14:30    |  12/16 --ink-muted, tabular-nums
|#| School Groep 5 |  13/17 weight 600 --ink, max 2 lines
|#| [SCHOOL]       |  10/14 caps, tint badge
+-+----------------+
```
- Change `display:flex` to a block stack. No `white-space:nowrap`, no ellipsis on one line.
- Padding 4px 6px 4px 8px, gap 4px between cards, left bar 3px (existing colour), radius `--radius-sm`.
- Title: 13px/17px in Allebei, 14px/18px in the single-kid view. `-webkit-line-clamp: 2`, `overflow-wrap:anywhere`. Set the full title in the `title` attribute. Clamped titles are an accepted trade-off at about 112px card text width (about 18 chars per line).
- Badge: inline-block, `padding:0 5px`, `border-radius:--radius-xs`, 10px/14px, weight 700, uppercase, letter-spacing .04em, margin-top 2px. The three tags always show, because the text is the cue.
- Card height: about 66px with 2 title lines, about 49px with 1. A cell scrolls inside itself above 3 cards (`overflow-y:auto`, as today).

## 4. Header row (one row, replaces `.filters`, `.form-actions` and the hint `<p>`)
Order, left to right: kid chips | week nav | week label (grows) | theme `.seg` | Afdrukken.
```
[Allebei][Edial][Loui]  [<][Vandaag][>]  Week 49 · 30 nov t/m 6 dec   [Sys|Licht|Donker] [Afdrukken (A4)]
```
- Container: `display:flex; align-items:center; gap:--space-2; flex-wrap:wrap; min-height:44px; margin-bottom:--space-2`. Do not use `.filters` (it has margin-bottom 16px). Add a `.week-bar` class in `app.css`.
- Sizes: chips and buttons 44px high, `padding 0 --space-3`, 14px text. "<" and ">" are 44x44. Week label 14px `--ink-muted`, `flex:1 1 auto`, `min-width:0`, one line, with "november" abbreviated to the 3-letter form below 1100px. Chips "Allebei" first, then kids (it is the default selection, so it comes first).
- 1024px: all on one row. Estimated width: chips 3 x 76 = 228, nav 44+84+44 = 172, theme about 190 with labels, print about 130, gaps about 60, which gives 780. The label gets about 190px (shortened, or ellipsis). If it is over, the theme labels drop to icons (`@container` or width less than 1100px: hide the `.seg` text, keep `aria-label`).
- 744-820px: row 1 = chips, theme, print. Row 2 = nav + label. Use `order` plus `flex-basis:100%` on the nav group.
- Phone (less than 600px): row 1 = chips (scroll-x allowed). Row 2 = nav + label. Row 3 = theme (icons) + print (right-aligned). Wrapping is acceptable here, the board scrolls anyway.
- Print hint: remove the `<p>`. Put `PRINT_HINT` in `title` and `aria-describedby` (a visually hidden span) on the print link. Touch has no hover, so keep the hint on the printed page `.bar`, where it already lives (print-hint.ts, `a049891`). Trade-off: iPad users never see the tooltip, so the hint reaches them only on the print page. This is the PM's call, recorded as an open question.

## 5. Task progress and states
- Counter stays: "0 / 5 klaar", 13px `--ink-muted`, tabular-nums. Left of it, a segmented bar: one square per task, 10x10px, gap 3px, `--radius-xs`. Filled = `--clear` fill and border; empty = `--surface` fill and 1.5px `--line-strong` border. Max 12 squares, above that group them (and the counter stays the source of truth).
- aria: the bar is `role="img" aria-label="0 van 5 taken klaar"` and the visible counter text is `aria-hidden` (so it is announced once). Filled vs hollow is enough, because it is not colour alone (1.4.11; `--clear` #16794a is about 5.5:1 on white).
- Done tile (exists as `.tile.done`): add `text-decoration-thickness:1.5px`, background `--surface-inset` (more muted than today's `--surface`), `--ink-muted` text. The check box is filled `--clear` with a "✓". Open tile: `--surface-raised`. A done tile keeps its position (no re-sort).
- Late: unchanged ("te laat" in `--warning`, only when not done).

## 6. Kid borders (grid and task panels)
Existing and correct: Edial (`kid-a`) 2px solid `--ink-muted`; Loui (`kid-b`) 2px dashed plus hatch. Keep both, and apply the same classes to **single-kid** view: wrap `.day` and `.tasks` in `kid-a` / `kid-b` by the kid's index in the data (today single view has no cue). The chip of the kid gets the same border style (solid or dashed) as a legend. Hatch stays at `--line` so text stays above 4.5:1.

## 7. Vertical budget (Allebei, 1024x768, viewport 690)
| Block | px |
|---|---|
| App nav (existing) | 48 |
| Header row | 44 + 8 gap = 52 |
| Day heads | 24 |
| 2 kid rows | 2 x 190 = 380 |
| Row and panel gaps | 12 |
| 2 task panels (head 24 + 1 tile row 44 + padding 12) | 80 |
| Bottom margin | 8 |
| Total | 604 |
Slack of about 86px: let the kid rows grow (`flex:1`) up to 230px. Make `.board-scroll` `height: calc(100dvh - 48px - 52px - 16px)` at min-width 1000px; below that it flows naturally. A cell at 190px holds 3 cards of 1-2 title lines, longer days scroll inside the cell. Tiles: 5 tasks per kid at about 440px panel width = 2 per row, so 3 rows = 140px. This does not fit, so cap panel tiles to 2 rows and show the existing "+N meer". **Open for PM:** or accept that the page scrolls at 5 or more tasks.

## Open questions
1. Hint-as-tooltip is invisible on iPad touch. Accept, or add it to the Afdrukken `aria-label` and the print page only?
2. Change the sort for the wall too (the shared domain)? Assumed yes.
3. Architect: `.board.app` modifier, the NEW `--tag-*-soft` tokens in `public/tokens.css` and `tokens.json`, and whether the second theme control may live in the Mijn week tab.

## Implementation notes (HC-51, as built)
- Sort: `byStart` in `my-week.ts` (timed by start; untimed by day part ochtend < middag < avond < none, "hele dag" and all-day dates count as none; then title). The day part is a sort key only; `Block` is unchanged. Wall, print and weekmail follow.
- `.board.app` modifier (set by `Board`); all HC-51 CSS is at the end of `public/board.css`. The wall keeps its own rules. The app card shows `start–end`; the wall still shows the start only (the parity test compares the start).
- Tag tints are `color-mix` of existing tokens inside `[data-theme="day"] .board.app` (no new hex values; `tokens.ts` parity untouched). Untimed cards have no time line (PRD AC7), not a day-part label.
- Header: `.week-bar` (app.css). Theme segmented control uses `setTheme`/`readTheme`/`onThemeChange`; the print hint is the Afdrukken `title` only.
- Fit: `.board-scroll` is viewport height from 1000px wide; task tiles are capped at about two rows and scroll inside (the "+N meer" cue stays HC-45). Not yet checked on a real iPad or browser at 1024x768 / 1180x820.
