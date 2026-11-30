# PRD: Uitjes (weekend brief in the app)

> Status: approved · 2026-11-30 · by user in chat ("Ok", source = Drive Key docs/uitjes.md) · Owner: product-manager · Backlog: M5 / HC-31

## Problem
Dan's own scheduled Claude task writes a weekly (and Thursday) weekend brief with plans, weather, rain backups and links to every event. It lives in Drive, so the family has to open a file to use it. Dan's ask: include links to events "zodat we niet hoeven te zoeken".

## Goal and success measure
Show the latest brief as-is in Meer → Uitjes (supports "one place for family life", docs/GOAL.md). Success: after Dan's task updates the file, the family sees the new brief in the app within a day, with working event links and zero calendar entries.

## Users and user stories
- As a parent, I want to read the current weekend brief in the app and tap an event link so that I don't have to search.
- As Dan, I want my existing task's file to be the only thing I maintain.

## Source
File `uitjes.md` (text/markdown) in Drive folder "Key docs" (id 1MXzSheMWOHFJ7Bg1fwfW-zjcs104pQhB, owned by the assistant account, shared with Dan). Dan's task rewrites it as a free-form brief: `# Weekend family plans`, an "Updated <date>" line, `##` sections (Weather, Top 3 picks, Local this weekend, Leiden special, Movies, Rain backup, Free or at home idea, Outlook: next 4 weeks with `###` per weekend, Book ahead), numbered/bulleted items, **bold** names, inline links `[label](https://...)`. Currently English. No grammar is imposed.

## Scope
- Ingest: the daily Claude triage run reads Key docs/uitjes.md read-only (Drive connector; folder id in automation/triage/config.json) and posts the text to `POST /api/automation/v1/uitjes` (token auth like other automation endpoints, size cap 64 KB). The endpoint replaces the stored brief (one row) and keeps the previous one for rollback. Same content hash = no-op.
- Display: Meer → Uitjes shows the latest brief, rendered from a safe Markdown subset: headings #–###, paragraphs, bullet and numbered lists, bold/italic, inline links. Everything else is shown as escaped text. Markdown backslash escapes (`\#`, `\*`, `\_` etc., as Drive returns them) are unescaped.
- Links: only http/https, clickable labels, new tab, rel="noopener noreferrer".
- Header: "Bijgewerkt: <Updated line, else fetch time>". Dutch UI chrome, brief content as-is.
- The December seed docs/reference/uitjes/2026-12.md is kept only as an old reference; it is not used by the app (remove the mention from docs when convenient).

## Non-goals
- Never in calendars, tasks, invites or the digest.
- No month grouping, filters, or per-idea parsing; no editing in the app; no scraping or discovery.
- No raw HTML, images or scripts; no full Markdown (tables, code, etc.).

## Acceptance criteria
1. Given a brief with `## Weather`, a numbered list and a bullet list, when rendered, then the DOM has h2, ol/li and ul/li elements with the text in order.
2. Given `**Name** [Tickets](https://example.com/x)`, when rendered, then a `<strong>` and an `<a href="https://example.com/x" target="_blank" rel="noopener noreferrer">` with label "Tickets" exist.
3. Given Drive-style escapes such as `\# 1`, `snake\_case`, `\*not bold\*`, when rendered, then the text shows `# 1`, `snake_case`, `*not bold*` with no stray backslashes and no bold/italic applied.
4. Given `[x](javascript:alert(1))` or `[x](data:text/html,...)`, when rendered, then no `<a>` is created and the text is shown escaped.
5. Given `<script>alert(1)</script>`, `<img src=x onerror=...>` or `![i](https://a/b.png)`, when rendered, then no script/img elements exist and the text is escaped.
6. Given an authenticated POST with new text, when stored, then GET returns the new brief and the previous one is retained; the response says replaced.
7. Given a POST whose content hash equals the stored one, when processed, then nothing changes (no new row/version, response says unchanged).
8. Given a POST without or with a wrong token, then 401 and nothing stored. A body over 64 KB is rejected (413) and nothing stored.
9. Given a stored brief with "Updated 28 Nov 2026", when the screen opens, then "Bijgewerkt: Updated 28 Nov 2026" shows; without such a line the fetch time shows.
10. Given no brief stored, when the screen opens, then a friendly Dutch empty state shows.
11. Given a stored brief, when calendars, tasks or the digest are generated, then no Uitjes data appears.

## Risks and assumptions
Riskiest: the daily run reliably reads Drive and posts the file; test early with a copy of the real file. Assumption: content is untrusted (escaped, URL allowlist). Assumption: Dan's task keeps writing roughly this Markdown; unknown constructs degrade to plain text, never break the page.

## Effort and sequencing
M, value lane. Slice 1: endpoint + storage (replace, hash, rollback row, 401, cap). Slice 2: safe renderer + Meer screen. Slice 3: triage run reads Drive and posts.

## Open questions
1. The brief is English: ask Dan's own task to write Dutch? Default: show as is.
2. Show a short "Uitjes dit weekend" hint in Overzicht or the digest? Default: no (v1).
