Parent Cockpit is the control room for a family's week: school email, forms, payments, pickups, appointments and kit, turned into items with a status and an owner, with a copilot that drafts the next step. One system serves the browser app, the iPad app and the phone app. It is calm, exact and dense on desktop, and the same thing with bigger targets on touch.

## Principles

- **Status before story.** Every screen answers "what needs me, and by when?" first. The annunciator levels (`warning`, `caution`, `advisory`, `clear`, `idle`) order everything.
- **Exact, never vague.** Real names, 24-hour times, euro amounts, gate numbers: "Leo · Gate B · 15:15", never "pickup soon".
- **Copilot drafts, parents decide.** Copilot proposes; a person taps Send. Nothing is sent, paid or signed automatically.
- **Quiet by default.** Neutral greys carry the UI. Colour appears only for the accent (`beacon`), a status, or a child's identity.

## Content fundamentals

- Voice: a capable co-parent. Short sentences, plain words, no exclamation marks, no emoji in the UI.
- Address the parent as "you"; Copilot speaks as "I" ("I couldn't find a driver for Thursday").
- Sentence case everywhere, including buttons and headings. Overline labels are sentence case in copy and uppercased by CSS.
- Item titles lead with the thing: "Swim kit for Thursday", "Sign the zoo trip consent form", "Top up school lunch account".
- Buttons are verbs that name the result: "Send to Sam", "Mark packed", "Pay € 42.00". Never "OK", "Submit" or "Confirm".
- Item keys: child prefix + number (`MIA-24`, `LEO-11`, `NOOR-6`), `FAM` for household items. Set them in the `key` style.
- Times are 24-hour in `time` style (15:15 – 16:30). Dates are "Thu 3 Dec" in rows and "Thursday 3 December" in titles. Money is "€ 42.00".
- Errors say what to fix: "Enter an amount in euros, like 12.50." Empty states say what will appear: "Nothing needs you today. New school emails land here."

## Color

Two themes, **Night** (first, the default) and **Day**. Build with tokens only; never hard-code a hex.

- Grounds, darkest to lightest in Night: `bg` (app ground, sidebar) → `surface` (main panes) → `surface-raised` (floating: Copilot, menus, sheets) → `surface-hover` (hover, selected nav) and `surface-inset` (code chips, kbd, composer well).
- Edges: `line` for hairlines between panes and rows; `line-strong` for every control border (3:1 on all surfaces).
- Text: `ink` for primary, `ink-muted` for secondary (both 4.5:1 on every ground in both themes). `ink-faint` is for icons at rest, placeholders and disabled labels only.
- Accent: `beacon` is the one accent: primary buttons, links, selection, focus, Copilot. Hover is `beacon-strong`, tinted grounds are `beacon-soft`, text on a beacon fill is `on-beacon`. Use it for the single most important thing on a screen.
- Status, the annunciator: `warning` (act now), `caution` (decide today), `advisory` (read when you can), `clear` (done or confirmed), each with a `-soft` ground. Always paired with its glyph and a word through StatusPill, so it reads without colour; clear and warning are told apart by shape (circle check vs octagon), not by green vs red alone.
- Children: `kid-1` … `kid-5` with `on-kid` initials. Assigned once per child, used for avatars, calendar lanes and row dots. Kid colours never signal status, and a child's name is always on screen beside the colour.

## Typography

Geist for the interface, Geist Mono for keys, times and money (both from Google Fonts; fall back to the system UI stacks in `type.families`).

- Desktop density: `body-sm` (13/20) for rows, sidebar and buttons; `body` (15/22) for descriptions and Copilot; `headline` (15/22, 600) for section and card titles; `label` (12/16) for metadata; `overline` (11/16, uppercase) for group headers.
- Titles: `title-2` (22/28) for an item's detail title, `title-1` (28/34) for screen titles, `display` (56/58) only on the marketing site and the empty Today screen.
- Touch (iPad, phone): step up one size. `body-sm` becomes `body`, `body` becomes `body-touch` (17/24). Phone large titles are 34/40. Inputs are always 17px on touch.
- `key` and `time` are tabular; align them in columns. Never set running text in mono.
- Headings are weight 600 with negative tracking; nothing heavier than 600.

## Spacing and layout

- 4px base: `space-1` (4) to `space-16` (64). Rows: `space-2` vertical on desktop, `space-3` on touch. Cards: `space-4` padding. Pane gutters: `space-6` desktop, `space-5` iPad, `space-4` phone.
- Layouts switch on width (`bp-phone`, `bp-tablet` 744, `bp-desktop` 1180, `bp-wide` 1440), not on device. See Platforms.
- Fixed widths: `sidebar-width` 240, `list-width` 380, `copilot-width` 400, text measure `content-max` 720.
- Controls: `control-sm` 28 (desktop toolbars), `control-md` 32 (desktop default), `control-touch` 44 (minimum on iPad and phone, for everything tappable).

## Shape and depth

- Radii are small: `radius-xs` 4 (kbd, code), `radius-sm` 6 (buttons, inputs, nav items, pills), `radius-md` 10 (cards, composer), `radius-lg` 14 (app panes, Copilot, sheets). `radius-full` only for avatars, round icon buttons and the tab-bar pill.
- Depth is borders first. Panes sit on `bg` with a `line` border and no shadow. Only floating layers (Copilot, menus, sheets, command menu) take `shadow-lg`; the primary button takes `shadow-sm`.
- Focus is `focus-ring` on every control: a 2px gap in the ground colour, then 2px of solid `beacon`, following the element's radius. Rows show focus as an inset 2px `beacon` line.

## Motion

- Fast and functional: 120ms for hover and press colour changes, 180ms ease-out for panes and Copilot opening, 240ms for phone sheets (spring on iOS).
- Nothing loops, bounces or celebrates. Marking an item Clear swaps the glyph, then the row slides to the Clear group.
- Under reduced motion, swap slides for cross-fades and drop transitions on hover.

## Iconography

- One line set on a 24 grid, 1.75 stroke, round caps and joins, drawn at 16px (desktop) and 20–22px (touch), coloured with `currentColor`. Use the `Icon` component; `Cockpit.iconNames` lists the set.
- Icons sit in `ink-faint` at rest and `ink` when active or hovered.
- Status glyphs (`status-warning` octagon, `status-caution` triangle, `status-advisory` circle i, `status-clear` circle check, `status-idle` dashed circle) are reserved for StatusPill.
- `sparkle` means Copilot and nothing else.
- No emoji in the product UI. No logo has been designed yet: set the name "Parent Cockpit" in Geist 600 until a mark exists.

## Using the components

Components live in `components/bundle.js` as `window.Cockpit` and need React 18 on the page; styles are `components/bundle.css` on top of the token CSS. Wrap every iPad and phone screen in an element with class `cp-touch`, which raises controls, rows and inputs to touch size. The layout pages (BrowserShell, TabletShell, PhoneShell) show how the pieces assemble on each platform.

Component READMEs: [BrowserShell](components/BrowserShell/README.md), [Button](components/Button/README.md), [CopilotPanel](components/CopilotPanel/README.md), [EventCard](components/EventCard/README.md), [Icon](components/Icon/README.md), [ItemRow](components/ItemRow/README.md), [Kbd](components/Kbd/README.md), [KidAvatar](components/KidAvatar/README.md), [NavItem](components/NavItem/README.md), [PhoneShell](components/PhoneShell/README.md), [Segmented](components/Segmented/README.md), [StatusPill](components/StatusPill/README.md), [TabBar](components/TabBar/README.md), [TabletShell](components/TabletShell/README.md), [TextField](components/TextField/README.md). `Cover` has no README yet.

- Lists: `ItemRow` (single line on desktop, `stacked` on touch), sorted warning → caution → advisory → idle, then by due time; clear items collapse at the end.
- Detail: toolbar with key, title, counter and previous/next; then `title-2`, description in `body`, Activity; properties in a 240px column on desktop, below the text on phone.
- Schedule: `EventCard` stacks with `space-2` gaps, grouped by morning, afternoon and evening.
- Copilot: `CopilotPanel` floating on browser, a right column on iPad, a sheet on phone.
