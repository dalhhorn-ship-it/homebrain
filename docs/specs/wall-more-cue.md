# PRD: "+N meer" cue when wall cells overflow

> Status: draft, awaiting Dan's approval · Owner: product-manager · Backlog: M6 / HC-45 (leftover of HC-40, TD-051 b and d)

## Problem
On the wall and in Meer > Mijn week, extra content can disappear without a sign. Checked in the code:
- Allebei day cells (`.board .cell`, public/board.css:47) and single-kid day columns (`.board .blocks`, :12) have no block limit and scroll inside themselves. With more than 7 blocks the rest is out of sight on a wall nobody scrolls (TD-051 b).
- Task lists are capped at 7 and already show "+N meer" for what is beyond 7 (public/wall.js:81 and :183, src/features/my-week/ui/board.tsx:63, :93). But at 1024x768 the 7 tiles may not fit the panel height; the tile list then scrolls inside the panel without a cue (HC-40 AC 8 allows this scroll but gives no sign of it).
- A4 print: the Allebei page already caps a cell and prints "+N meer" (src/features/my-week/domain/print.ts:36-43). The single-kid page does not: its day boxes clip silently (`.day{overflow:hidden}`) and have no cap (TD-051 d).

## Goal and success measure
Serves GOAL "For Loui" / criterion 7: the wall is a trusted overview, so it must never hide content without saying so. Success: no case where content is clipped or scrolled out of view without a visible "+N meer"; Dan hears no "I did not know there was more".

## Users and user stories
- As a parent or kid looking at the wall, I want to see when a day has more blocks than shown so that I do not miss a Toets or an appointment.
- As a parent printing the week, I want the same cue on paper.

## Scope
1. **Day cells and day columns (wall and app Board, same markup/CSS):** a cell or column shows at most 7 blocks. With more than 7, it shows the first 6 and a line "+N meer" where N is the number not shown (always 2 or more, so never "+1 meer"). Blocks stay in the existing order. The existing note line is not counted as a block.
2. **Task panels (Allebei) and the single-kid task list:** the visible tiles and "+N meer" must agree with what the screen really shows. If the 7 allowed tiles do not fit at 1024x768, the cue counts them too (for example 5 tiles shown, "+2 meer"; with more than 7 tasks the cue includes those beyond 7 as well). One cue per panel, in the existing place. Architect decides how; the outcome is fixed by the criteria below.
3. **A4 print, single-kid page:** same rule as 1 for a day box, with a cap that fits the box without clipping. The Allebei print page keeps its current rule (it already has the cue).
4. The cue is text, never colour alone, at least the size of the cell text, and the same wording on wall, app and paper.

## Non-goals
Scrolling or tapping the cue to reveal the hidden blocks (the full list lives in Kalender); changing the 7-task cap; changing the Allebei print cap; per-cell auto-fit by measuring text; a real-iPad pass (TD-051 b stays a known limit, but now with a cue); new colours or layout.

## Acceptance criteria
1. Given a day cell (Allebei or single-kid) with 7 blocks, then all 7 show and there is no cue.
2. Given a day cell with 9 blocks, then 6 show and "+3 meer"; with 8 blocks, 6 show and "+2 meer"; the cell has no inner scrollbar and the page does not scroll.
3. Given the same data in the wall and in Meer > Mijn week, then both show the same blocks and the same cue (the parity test covers it).
4. Given 1024x768 and 1180x820, one kid with 7 tasks and one with 9, then each panel shows only tiles that are fully visible, plus one "+N meer" whose N equals the tasks not visible (for the 9-task kid at least 2); no tile is reachable only by scrolling.
5. Given tasks that fit (for example 3), then no cue shows.
6. Given the single-kid print page with a day of 9 blocks, then the box shows the first blocks that fit plus "+N meer" and nothing is clipped without a cue; given the Allebei print page, it is unchanged and still one A4 landscape page.
7. Given the wall token, then no read response changes (the cue is built from data already returned); all HC-37 and HC-40 guard tests still pass.
8. Given screen readers, then the cue is read as text in reading order after the last visible block.

## UX / behaviour notes
Cue line: muted text "+2 meer", same row height as a block line, bottom of the cell. Dutch only. Empty cell still "Vrij". No change to ticking, undo or idle return.

## Risks and assumptions
- Riskiest: the 7-block threshold (6 shown plus the cue) hides one more block than the cell can physically show today, and a single-kid column with tall blocks may still not fit 7 at 768 px height. Test with a realistic full week at both sizes (docs/reviews/screenshots/hc-40/ setup); fallback is a lower cap for single-kid columns only, same wording.
- Assumption: the parent app Board follows the same cap (a parent has Kalender for the full list); the HC-40 parity test stays valid.
- Assumption: wording "+N meer" matches the existing task cue, so Dan asked for "+2 meer" and not a new phrase.

## Effort and sequencing
S: shared cap rule in the week read/render path, CSS for the cue, the single-kid print cap, tests. Depends on HC-40 (done). No ADR needed unless the architect moves the cap into the read model.

## Open questions
1. Cap of 7 blocks per cell (default) or fewer on the single-kid columns? Default: 7 everywhere, adjust after the screenshot check.
2. Should the Allebei print cap (8 shown) be aligned to 7? Default: no, leave as is.
