# Layout Spec: Tasks Kanban Board (iPad App)

To keep the **Tasks** tab consistent with the rest of the iPad experience, the Kanban board should feel fast, dense, and viewport-locked—combining **Linear’s** clean board structure with **Obsidian’s** flexible pane behavior.

## 1. Top Bar & Contextual Sub-Bar

* **Consistent primary top bar:** Keep the main navigation tabs (`Overview`, `Calendar`, `Tests`, **`Tasks`**, `More`), search/command trigger (`⌘K`), and primary action (`+ Plan`) anchored at the top.
* **Compact sub-bar (36–40px height):** Place all board-specific controls in a thin secondary bar directly beneath the top bar:
  * **Left:** Quick scope tabs (`My Tasks` | `Unassigned` | `All`) so users can switch ownership views with a single tap.
  * **Right:** A compact **View Switcher** (`Board` | `List`), lightweight filter pills (e.g., `Due Date`, `Subject`, `Owner`), and a toggle to show or hide completed columns.

## 2. Board Canvas & Column Structure

* **Viewport-locked horizontal canvas:** Lock the board to the full remaining height of the iPad screen. Columns scroll vertically and independently, while the board scrolls smoothly horizontally if more columns exist than fit on screen.
* **Column sizing & count:** Aim for fixed-width columns (around 280–320px) so 3 to 4 columns sit comfortably side by side in landscape mode, with a slight peek of the next column if horizontally scrollable.
  * **Recommended default columns:** `Unassigned / Triage`, `To Do`, `In Progress`, and `Done`.
  * **Collapsible columns:** Allow low-priority columns (like `Done` or `Backlog`) to collapse into a narrow vertical strip (~40px wide) with rotated title and count, freeing up space for active work.
* **Sticky column headers:** Keep each column header pinned while scrolling its cards. Each header should contain only:
  * Status icon + Column title + Task count.
  * An inline `+` button on the right to create a task directly inside that column.

## 3. Card Layout & Density

* **High-density, scannable cards:** Keep cards compact so 6–8 tasks are visible per column without excessive scrolling.
* **Two-tier internal structure:**
  * **Top area:** Concise task title (clamped to 2 lines) with an optional inline category/subject label.
  * **Bottom metadata strip:** Left-aligned due date (or linked school event) and right-aligned assignee avatar (or a quick-tap empty slot for unassigned tasks) plus a compact subtask counter (e.g., `2/4`).
* **Direct inline creation:** Tapping the column's `+` button opens a lightweight inline input card at the top of the column—no full-screen modal needed for quick entry.

## 4. Right-Hand Inspector Drawer (Detail View)

* **Keep board context visible:** Tapping a task card should not navigate to a separate full-screen page. Instead, slide open a right-hand **Inspector Drawer** (around 380–420px wide, similar to Obsidian’s side pane) while keeping the Kanban board visible on the left.
* **Drawer layout:**
  * **Header:** Status dropdown, assignee switcher, and close button.
  * **Body:** Editable title, notes/description, checklist/subtasks, and linked context (e.g., source school mail or calendar event).
  * **Quick dismissal:** Tap outside the drawer, swipe it away, or press `Esc` on an external keyboard.

## 5. Touch, Drag-and-Drop & Empty States

* **Effortless reordering:** Support drag-and-drop between columns with a clear, full-width drop placeholder showing where the card will land.
* **One-tap & long-press shortcuts:** Offer a quick context menu on long-press (or right-click with trackpad) to move status, assign an owner, or set a due date without needing to drag across the screen.
* **Minimal empty columns:** Avoid heavy bordered empty boxes. Leave the column track clean with a single subtle `+ Add task` button positioned near the top.
* **Portrait & Split View behavior:** Maintain the fixed column width rather than squishing columns; let the user swipe horizontally between columns with optional snap-to-column scrolling.