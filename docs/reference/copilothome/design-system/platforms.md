# Platforms

One set of tokens and components, three layouts. Pick the layout by window width, so a narrow browser window or an iPad in Slide Over gets the phone layout.

| | Phone | iPad | Browser |
| --- | --- | --- | --- |
| Width | below `bp-tablet` (744) | `bp-tablet` to `bp-desktop` (744–1179), and landscape up to 1366 | `bp-desktop` (1180) and up |
| Navigation | `TabBar`: Today, Inbox, Copilot, Family, More | Sidebar, collapsible behind a toolbar button; shown in landscape | Sidebar always shown, `sidebar-width` |
| Panes | One screen at a time, push navigation | List (`list-width`) + detail | Sidebar + one main pane (list or detail) |
| Copilot | Full-height sheet from its tab | Right column, `copilot-width`, pushes the detail | Floats bottom-right; docks as a column at `bp-wide` |
| Density | `.cp-touch`, rows `stacked` | `.cp-touch`, rows `stacked` | Desktop: `body-sm` rows, single line |
| Minimum target | `control-touch` 44 | `control-touch` 44 | `control-sm` 28 in toolbars, `control-md` 32 elsewhere |
| Body text | `body-touch` 17 | `body-touch` 17 | `body` 15, rows `body-sm` 13 |
| Gutter | `space-4` | `space-5` | `space-6`, detail inset `space-12` |
| Shortcuts | none | shown when a keyboard is attached | always; `Kbd` in tooltips and menus |

Layout components: [PhoneShell](components/PhoneShell/README.md), [TabletShell](components/TabletShell/README.md), [BrowserShell](components/BrowserShell/README.md), [TabBar](components/TabBar/README.md), [Button](components/Button/README.md).

## Browser

- The window is `bg`. The sidebar sits directly on it; the main pane is `surface`, `radius-lg`, a `line` border, inset `space-2` from the top, right and bottom.
- Keyboard first: `C` new item, `/` search, `⌘K` command menu, `⌘J` Copilot, `J`/`K` move, `Enter` open, `Esc` back.
- Hover states are allowed to carry information (a row's full title, a property's history). Never only there: everything is also reachable by keyboard.

## iPad

- Treat it as touch first, with the browser's structure: list on the left, detail on the right.
- Support Split View and Stage Manager widths by following the breakpoints, not the device model.
- Pointer and keyboard: when a trackpad is attached, rows get the hover state; when a keyboard is attached, show the sidebar's shortcut hints.
- Copilot opens as a right column. In portrait it replaces the list pane while open.

## Phone

- Large title (`title-1`, 34/40 on phone) with the date above it as a `label`. It collapses into the nav bar on scroll.
- Today: Next up (two or three EventCards), then Needs you (warning and caution items only), then everything else under a "Later" fold.
- Item detail is a pushed screen; properties stack under the description as a grouped list.
- Copilot is a sheet with `radius-lg` top corners over a dimmed screen; its composer sits above the keyboard.
- Respect safe areas: the tab bar adds the bottom inset; sticky headers clear the status bar.
- Native controls where the platform expects them: date and time pickers, share sheet, haptics on Mark clear (light impact) and on warning alerts (notification warning).
