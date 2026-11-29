# Icon

Line icons on a 24 grid, drawn at 16px on desktop and 20px on touch with a 1.75 stroke and round caps. Pass `name` from `Cockpit.iconNames`; the icon takes `currentColor`, so colour it from its parent (`ink-faint` at rest, `ink` when active).

- Give a `title` only when the icon stands alone and carries meaning; otherwise it is hidden from assistive tech.
- The five `status-*` glyphs belong to StatusPill. Do not reuse them as decoration.
- Copilot is always `sparkle`. Nothing else uses it.
- Do not mix in emoji or a second icon set.
