# Public contract for HC-48 / HC-49 / HC-50 acceptance tests (slug mijn-week-tab-print-margins-theme)

The PRD names no storage key, DOM hook or control shape for the theme. This is the smallest contract; the tests reach it only
through `helpers.ts`. Change it here and there together.

## Tab (HC-48)
- Top tab (nav labelled "Hoofdmenu", on phone the same nav inside the opened Menu panel) order:
  Overzicht, Mijn week, Kalender, Schema, Toetsen, Taken, Schoolnieuws, Things to do, Meer.
- The Mijn week tab shows what Meer > Mijn week showed: kid chips Edial / Loui / Allebei (pressed/selected via aria-pressed),
  week navigation ("Vandaag" button), link "Afdrukken (A4)". The saved kid filter is restored after a reload (new mount).
- Meer: a row "Wandscherm" (link card + tick log) and no row named "Mijn week", no kid chips, no "Afdrukken (A4)".

## Theme (HC-50)
- Choice stored per device in `localStorage["theme"]`, value `"system"` | `"light"` | `"dark"`. Absent or any other value = system.
- Applied value: attribute `data-theme` on `document.documentElement`: `"day"` (light) or `"night"` (dark). System resolves with
  `window.matchMedia("(prefers-color-scheme: dark)")`, and follows its `change` event without reload.
- The signed-in Shell applies the stored choice when it mounts, and on every change (no reload).
- `<meta name="theme-color">` content follows the active theme: night `#0b0c0e`, day `#f5f6f8` (the `--bg` token of each palette).
- Control: Meer > Instellingen has a group named "Thema" holding three options named exactly Systeem, Licht, Donker (button or
  role=radio), the selected one marked with aria-pressed / aria-checked / aria-selected. Tap area >= 44 px.
- No flash: `public/index.html` has, in `<head>` before the first stylesheet link, a synchronous classic script (inline, or an
  external src without defer/async/type=module served from `public/`) that reads `localStorage["theme"]`, resolves system via
  matchMedia and sets `data-theme` on `document.documentElement` before first paint. The tests run that script.
- Print pages and the wall do not read the theme (c15).

## Print (HC-49)
- `GET /api/app/my-week/print?kid=<id>|both&week=<day>` is unchanged in URL. Its CSS has `@page` with `size:A4 landscape` and
  margin >= 10mm on every side; fixed heights in mm of the page sheet fit the printable 190mm and leave no empty strip over 10mm.
