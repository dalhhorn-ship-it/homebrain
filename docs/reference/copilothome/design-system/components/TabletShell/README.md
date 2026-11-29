# TabletShell

The iPad layout from `bp-tablet` (shown in landscape at 1180 × 820): list pane and detail pane side by side, sidebar collapsed behind the toolbar button. Wrapped in `.cp-touch`, so every control is at least `control-touch`.

- List pane `list-width`, rows `stacked`; the selected row is `beacon-soft`.
- Detail pane keeps the browser's structure with a `space-6` inset and the properties column below the text in portrait.
- Landscape with a keyboard attached shows the sidebar and the Kbd hints; without a keyboard, hide hints.
- Copilot opens as a right column `copilot-width` wide and pushes the detail pane; in portrait it replaces the list pane.
