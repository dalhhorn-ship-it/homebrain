# Handoff — 2026-11-29 ~20:35 — mission ipad-kanban running (overnight, autonomous)

## Task
Mission `ipad-kanban` (docs/missions/ipad-kanban.md, go "go" by Dan, caps $50 / 10h / 40 cont., until 2026-11-30T06:25Z). Milestone M4 in docs/BACKLOG.md: HC-24 iPad layout, HC-25 kanban Taken, HC-26 agenda cards, HC-27 mail data into live D1 add-only. Dan's source specs: docs/reference/ipad/*.md. Never stop to ask; log assumptions; never push/merge main.

## State
- Branch claude/dazzling-pasteur-5i1cby (session branch; mission header says so).
- PRDs being written by product-manager (docs/specs/ipad-kanban-*.md), background.
- Live D1 homebrain id 794a49a7-bd85-40d0-81a2-bb518a308aaa: reachable via Cloudflare MCP d1_database_query. All 11 migrations applied, 2 kids, 0 dates/cards/summaries/processed_mail.

## Plan
1. PRDs → test-writer acceptance tests → developers: slice A layout shell (HC-24) first, then B kanban (HC-25, needs column/position API + migration in code only) and C agenda cards (HC-26) in parallel.
2. HC-27: agent reads ~40 mails via Gmail connector following automation/triage/PROMPT.md, writes proposals JSON to scratchpad (never git). Convert with the app's own ingest code run against local SQLite, export only inserted rows as INSERT SQL, apply to live D1 via MCP. Anonymised fixture for tests/demo.
3. ui-comprehensive-tester screenshots (iPad landscape/portrait, phone), karen + jenny, morning report docs/missions/ipad-kanban-report.md.

## Watch out
- Live 1101 error unsolved (out of scope; note observations only).
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
