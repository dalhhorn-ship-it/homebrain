# Triage near-duplicates — build check (ux-ui-designer)

> Part of docs/design/triage-near-duplicates/design.md.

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

