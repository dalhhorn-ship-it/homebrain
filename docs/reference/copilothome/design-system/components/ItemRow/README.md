# ItemRow

One thing a parent has to handle: a form, a payment, a kit, a booking. Every item has a key (`MIA-24`: the child's prefix, or `FAM` for the household), a status level, a title, the children involved and a due time.

Props: `id`, `title`, `level`, `kids` ([{kid, name}]), `meta` (source or place: "Westside Swim Club"), `due` ("Today 17:00", "Thu", "3 Dec"), `dueTone` (`caution` | `warning` when the deadline is the problem), `selected`, `stacked` (two-line layout for phone and narrow iPad panes), `onClick`.

- Titles start with the thing, not the verb's subject: "Swim kit for Thursday", not "Mia needs her swim kit".
- Sort by level (warning first), then due time. Done items fall to a collapsed Clear group.
- Desktop: single line, compact glyph. Touch: `stacked`, 44px minimum.
- J/K moves selection on desktop; Enter opens the detail pane.
