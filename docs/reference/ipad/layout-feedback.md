# Layout Feedback: iPad App Redesign (Obsidian & Linear Style)

The current screen follows a traditional web layout with a fixed left sidebar and a large amount of unused vertical space. To achieve a sleek, native-feeling iPad experience inspired by **Linear** and **Obsidian**, the navigation should move to the top bar, and the canvas should become tighter, viewport-locked, and more direct to interact with.

---

## 1. Top Bar & Navigation

* **Remove the fixed left sidebar:** On an iPad, a permanent ~220px left sidebar takes up valuable horizontal space. Move **Overview**, **Calendar**, **Tests**, **Tasks**, and **More** into the top bar as compact tabs.
* **Unified header bar (44–48px height):** Consolidate navigation, context, and primary actions into a single top strip:
  * **Left:** Primary navigation tabs (as a segmented control or minimal text tabs with an active underline).
  * **Center / Right:** A compact date-range switcher (`< Mon 23 Nov – Sun 6 Dec >`), eliminating the need for the subtitle line below the page header.
  * **Far right:** A quick search / command button (`⌘K` or magnifying glass icon) placed directly next to the primary **`+ Plan`** action button.
* **Contextual sub-tabs:** Add a thin secondary bar directly beneath the main top bar for view-specific filters (for example, inside *Tasks*: `My Tasks` | `Unassigned` | `Completed`, similar to how Linear organizes views and filters).

---

## 2. Canvas & Grid Structure

* **Viewport-locked pane heights:** Currently, the four sections (*Agenda*, *My Tasks*, *Unassigned*, and *New from School News*) stop halfway down the screen as short empty boxes. Give columns a full-height layout matching the iPad viewport with independent scrolling per pane, similar to split panes in Obsidian.
* **Asymmetric 2-column (or collapsible 3-column) split:**
  * **Left primary pane (55–60% width):** Dedicate this to **Agenda** as the main timeline or two-week schedule. Extending this pane all the way to the bottom of the screen creates visual calm and structure.
  * **Right action pane (40–45% width):** Stack **My Tasks** and **Unassigned** here. Consider merging them into a single task pane with an inline tab toggle at the top (`My Tasks (0)` / `Unassigned (0)`) to reduce clutter.
  * **Collapsible drawer for School News:** Since **New from School News** is passive, incoming information, place it either as a compact inbox strip at the bottom of the right column or inside a collapsible right-hand drawer (like Obsidian's right sidebar for backlinks/outline) that can be toggled open or closed with a single tap.

---

## 3. Visual Hierarchy & Empty States

* **Remove the redundant page title:** Once **Overview** is highlighted as the active tab in the top bar, the large `H1` heading ("Overview") is no longer necessary. Removing it immediately frees up ~80px of vertical screen real estate.
* **Cleaner empty states & pane dividers:** Replace the dashed-border boxes with continuous, hairline `1px` dividers or distinct split panes. Inside an empty pane, show a centered icon, a single concise line of text, and a direct inline action (e.g., `+ Add task` or `Connect calendar`) so every section feels immediately actionable.
* **Touch- and keyboard-first density:** Keep list rows compact (around 36–40px row height) with clear, right-aligned tap targets (such as status toggles or assignee avatars) for comfortable interaction with both fingers and Apple Pencil.