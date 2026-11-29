# PhoneShell

The phone layout below `bp-tablet` (shown at 390 × 844): one column, large title, tab bar. Wrapped in `.cp-touch`.

- Gutter `space-4`. Large title in `title-1` with the date as its label above.
- Today stacks the next events as EventCards, then a "Needs you" list of `stacked` ItemRows (warning and caution only).
- Detail opens as a pushed screen; Copilot opens as a full-height sheet from its tab.
- Respect the safe areas: the tab bar adds `env(safe-area-inset-bottom)`, the header clears the status bar.
