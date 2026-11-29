# CopilotPanel

The family copilot. It reads the inbox, calendar and items, answers questions, and drafts actions a parent confirms. It never sends, pays or signs on its own.

Props: `context` (the key it is looking at, "MIA-24"), `messages` ([{from: "you" | "copilot", text}]), `suggestion` ({label, title, body, actions: [{label, icon}]}; the first action is primary), `placeholder`, `footnote`, `onClose`.

- Browser: floats bottom-right over the detail pane, `copilot-width` wide; docks beside it at `bp-wide`. Opens with ⌘J.
- iPad: slides in as a right column; the list pane hides while it is open in portrait.
- Phone: a full-height sheet from the Copilot tab, `radius-lg` on the top corners.
- Copilot speaks in short sentences, names people and times exactly, and ends with one proposed action. It says when it is unsure ("I couldn't find a driver for Thursday").
- Every suggestion is a draft with Send / Edit. Nothing leaves the app without a tap.
