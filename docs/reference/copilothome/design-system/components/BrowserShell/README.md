# BrowserShell

The browser layout at `bp-desktop` and up (shown at 1280 × 760): sidebar, one rounded main pane, Copilot floating bottom-right.

- Sidebar `sidebar-width` on `bg`; the main pane is `surface` with a `line` border and `radius-lg`, inset `space-2` from the window edge.
- The main pane shows either a list (ItemRow, single-line) or an item's detail: toolbar (key, title, counter, previous/next), then a text column capped at `content-max` and a 240px properties column.
- Copilot floats `space-6` from the corner with `shadow-lg`; from `bp-wide` it docks as a third column instead.
- Everything is reachable by keyboard: J/K, Enter, Esc, ⌘K, ⌘J.
