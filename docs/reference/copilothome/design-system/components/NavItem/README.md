# NavItem

A row in the sidebar (browser and iPad landscape) or in the phone's More screen. Shows an icon or a `leading` element (a KidAvatar for children), a label and an optional `count`.

Props: `icon`, `leading`, `label`, `count`, `alert` (count in `caution`, for items needing a decision), `active` (sets `aria-current="page"`), `href`.

- Order: Today, Inbox, My items, Calendar; then the Family group (one row per child); then Household (Money, School, Rides).
- Group headers use `.cp-nav-group` (overline style, written in sentence case).
- Counts are unread or open items, not totals. Hide a zero.
