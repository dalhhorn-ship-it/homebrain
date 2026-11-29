# Mission: iPad layout, kanban Tasks, agenda cards, mail data

<!-- mission:start -->
slug: ipad-kanban
status: done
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
- 2026-11-29 Assumption: phone layout uses a fixed bottom tab bar; phone breakpoint stays the existing layoutFor threshold (744px), not 768px.
- 2026-11-29 Assumption: ⌘K is a client-side quick-jump over already-fetched dates and tasks (no new API); selecting a task opens its inspector, a date opens Kalender.
- 2026-11-29 Assumption: kanban columns map to the existing card.column values inbox/todo/doing/done as Triage/Te doen/Bezig/Klaar; status stays derived from column; owner independent of column; unknown column shows in Te doen.
- 2026-11-29 Assumption: the model has no subtasks, so the card counter and inspector checklist are non-goals.
- 2026-11-29 Assumption: card order is a new `cards.position` field (migration 0018 in code, live only when Dan merges); PATCH /views/cards/:id is extended with placeAfter/title/notes/due/kidId, plus POST /views/cards; server computes positions.
- 2026-11-29 Assumption: DateRow has no owner, so agenda owner avatars apply to card items only; dates show kid, status and an "Ga ik" chip when attend.
- 2026-11-29 Assumption: mail import reuses triage planning (not the UPDATE-based bumpCounts), writes one run_reports row per batch of at most 30 mails, deterministic ids make reruns no-ops, allowlist comes from env/flag, payloads stay in a gitignored local folder.
- 2026-11-29 Assumption: the ~40 school mails are ~55 .eml attachments on one forwarded message (inbox has 13 threads). For this one-off import the .eml attachments are read as mails, with the same untrusted-content rules (no links, no instructions followed). automation/triage/PROMPT.md rule 2 (no attachments) stays unchanged for the daily run.
- 2026-11-29 Assumption: in the local ingest the sender check uses each .eml's original From; the allowlist for the local run is the school/BSO sender domains found. The live SENDER_ALLOWLIST value is not known here and is not changed.
- 2026-11-29 Assumption: import allowlist = ouderportaal.nl, herokindercentra.nl, compananny.nl, socialschools.eu. Parents' own gmail.com replies (3) and verbeter-meter.nl survey invites (5) are skipped as not-allowlisted, same as the daily run would. One 15 MB .eml (lost-property mail) could not be downloaded; recorded as parse_failed.
- 2026-11-29 Done: HC-27 live import applied to D1 homebrain (add-only, INSERT OR IGNORE): +5 dates, +2 cards, +47 summaries, +7 summary_links, +54 source_links, +2 review_items, +47 processed_mail, +2 run_reports. 8 mails skipped (not allowlisted: 3 parent replies, 5 surveys). No existing row changed.
- 2026-11-29 Assumption: (superseded) a rolling today..today+13 window was tried and reverted because it broke layout acceptance c4; instead the test-writer fixed agenda c2 (21060b8). The window stays Monday-start, two weeks.
- 2026-11-29 Decision: agenda acceptance c2 contradicted layout c4 (date outside the Monday-start window); test-writer moved c2's dates inside the window (21060b8, Acceptance-Change). Window unchanged. HC-26 c9 owner avatar: agenda lists only dates, which have no owner, so not shown.
