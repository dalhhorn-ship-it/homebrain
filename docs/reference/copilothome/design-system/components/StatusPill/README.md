# StatusPill

The annunciator: every item, event and alert has exactly one of five levels, each with its own colour, glyph shape and word, so the level reads without colour.

| level | glyph | means | example |
| --- | --- | --- | --- |
| `warning` | octagon | act now | Lunch account overdue, nobody confirmed for pickup in 30 min |
| `caution` | triangle | decide today | Sign the zoo trip form by 17:00 |
| `advisory` | circle i | read when you can | New term newsletter |
| `clear` | circle check | done or confirmed | Dentist booked |
| `idle` | dashed circle | not started, no deadline yet | Recital outfit |

- Full pill (glyph + word) in detail panes, cards and the phone. `compact` (glyph only, labelled for screen readers) in dense desktop rows.
- Override the word with `children` when a more specific one helps ("Needs packing", "Overdue"), keeping the level.
- One `warning` on a screen is loud. If three things are warnings, the levels are wrong.
