# TabBar

The phone's primary navigation: five tabs fixed to the bottom, `tabbar-height` plus the safe-area inset. Active tab gets a `beacon-soft` pill behind its icon.

Props: `items` ([{id, icon, label, badge}]), `active` (id or label), `label`.

- Tabs: Today, Inbox, Copilot, Family, More. Copilot sits in the middle.
- Badges count unread inbox items only. Never badge Today.
- On iPad and browser the sidebar replaces the tab bar.
