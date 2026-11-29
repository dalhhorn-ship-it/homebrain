# Mission: iPad layout, kanban Tasks, agenda cards, mail data

<!-- mission:start -->
slug: ipad-kanban
status: active
go: "go"
date: 2026-11-29
started_at: 2026-11-29T20:25:44Z
branch: claude/dazzling-pasteur-5i1cby
milestone: M4
features: 4
caps: usd=50 hours=10 continuations=40
scope_in: UI in src/ui and src/features/*/ui; task model and API for column/order with a D1 migration in code; triage import of the ~40 school mails via the Gmail connector and add-only writes to the live D1 homebrain; anonymised fixtures; tests; docs
scope_out: push or merge to main; production deploys; migrations on the live database; deleting or changing existing live data; sending invites or mail; push notifications; landing page; fixing the live 1101 error
<!-- mission:end -->

## Brief
Request: iPad layout for the app and a kanban Tasks board (Dan's two specs: ipad_layout_feedback.md, ipad_tasks_kanban_layout.md), better agenda cards, and real data from the school mail.

Plan of attack: product-manager writes PRDs; software-architect writes ADR (layout shell, task column/order fields); test-writer locks acceptance tests; developers build in parallel slices with reviewer + gate per slice; ui-comprehensive-tester (Playwright, iPad + phone); karen and jenny at the end; morning report with screenshots.

Features (cap 4): 1 iPad layout (top bar + sub-bar, viewport-locked panes, 60/40 Overview split, collapsible School News drawer, no H1, cleaner empty states, phone keeps working). 2 Kanban in Tasks (fixed columns, sticky headers, + per column, collapsible Done, compact cards, inline create, inspector drawer, drag, long-press menu, scope tabs, Board/List). 3 Better agenda cards (date, type icon/colour, kid label, owner, status). 4 Data from mail: ~40 mails via Gmail connector through triage rules, written to live D1 add-only, uncertain items to review queue, anonymised fixture for tests/demo, real mail never in git.

Scope in: UI, task model + API, a D1 migration in code (goes live only when Dan merges), triage import + add-only writes to live D1, tests, docs.
Scope out: push or merge to main, production deploys, migrations on the live database, deleting or changing existing live data, sending invites or mail, push notifications, landing page, fixing the live 1101 (observations noted only).

Caps: USD 50, 10 hours, 40 continuations.
Reply go to start.

## Decision log
- 2026-11-29 Assumption: work branch is the session branch claude/dazzling-pasteur-5i1cby (the only branch this cloud session may push to), not mission/ipad-kanban.
- 2026-11-29 Assumption: live D1 checked read-only before start: all 11 migrations applied, 2 kids, 0 dates/cards/summaries/processed mails.
