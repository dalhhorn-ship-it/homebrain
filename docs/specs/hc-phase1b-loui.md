# PRD: Loui's week (print) and wall mode

> Status: approved · 2026-11-29 · by mission hc-phase1b · Owner: product-manager · Backlog: M1 HC-14, HC-15

## Problem
Loui (Groep 6B) has no device. He needs a paper week and a wall screen he can read himself, without logging in. This carries over docs/specs/hc-phase1-loui.md, which stays the reference for content rules; this PRD fixes the settled design and keeps its acceptance criteria.

## Goal and success measure
Traces to GOAL outcome "For Loui" and criterion 7. Success: after 6 weeks Loui can tell what is coming this week from the page or the wall.

## Users and user stories
- As Loui, I want my tests, practise boxes, things to bring and school events on one page.
- As a parent, I want to print it on A4 in one click.
- As a parent, I want a wall screen with the next key dates, whole family or Loui only, that I can revoke.

## Scope
- **HC-14**: `GET /api/app/loui-week` (signed-in parents) returns the week data; `/print` serves an A4 HTML page (one page, large type, black-and-white). A "Meer" section with a week picker opens it.
- **HC-15**: `/api/app/wall/link` creates and revokes the wall link (signed-in parents only; token shown once, stored hashed). `GET /api/wall/dates` is public but needs a bearer token taken from the page URL fragment `/wall#t=`, checked against the hash. `public/wall.html` is a static shell: reads the token from the fragment, requests wake lock, refreshes every 5 minutes, shows "Hele gezin" or "Alleen Loui".
- Content and exclusions as in the original PRD (no parent cards, owners, summaries, email text, addresses, or Edial data on Loui surfaces).

## Non-goals
- Loui logging in or editing; Edial's page; native app; ticking boxes; write access via the link.

## Acceptance criteria
Original criteria 1-14 of docs/specs/hc-phase1-loui.md apply. Made concrete for the design:
1. Given seeded data (2 tests for Loui, 1 for Edial, parent cards, a study day), when `/api/app/loui-week` is read, then it has Loui's 2 tests with 2-3 empty practise boxes each and no Edial test, parent card or owner name.
2. Given a "meenemen" item on Thursday or a school event, when rendered, then it appears under that day, with time for events.
3. Given the print page, then it fits one A4 page for up to 4 tests and 6 events, continues without splitting a test, and shows "Geen toetsen of afspraken deze week" when empty.
4. Given the week picker, when another week is chosen, then that week is shown; given no session, `/api/app/loui-week` and `/print` refuse access.
5. Given a created link, when `/wall#t=<token>` loads, then `GET /api/wall/dates` returns the next 3-5 key dates sorted by date and nothing else; the token never appears in a server log or request path (header only).
6. Given a revoked or wrong token, or none, when requested, then 401/403 and no data; only a hash of the token is stored.
7. Given any non-GET request with the token, then it is rejected (read-only).
8. Given "Alleen Loui", then no Edial-specific items appear; given "Hele gezin", both children's.
9. Given the wall page open, when a Date is added, then it shows within the refresh interval (5 minutes; testable with an injected short interval); on refresh failure the last data stays with an offline hint.
10. Given the wall page, then wake lock is requested and, if unsupported, the page stays readable; first-date text is at least 32px at 1024x768 and 1920x1080 with 5 dates without scrolling.
11. Given the page source and API response, then no email address, card owner or summary text appears.

## Risks and assumptions
- Riskiest: a shared wall link leaks child data. Mitigation: revocation, hashed token, fragment (not in URL path or referrer), first names only.
- Assumption: creating a new link replaces (revokes) the old one; one active link at a time.
- Assumption: the week starts Monday; default view is the current week.
- Assumption: "meenemen" items come from Dates/notes tagged that way (original assumption).
- Assumption: the wall device is unknown; both modes exist, whole family is default.
- Assumption: wall data endpoint has a simple rate limit; no cookies are set.

## Size
S + S. Depends on HC-9. Slices: loui-week data and print, link create/revoke, wall data endpoint and shell.

## Open questions
Which tablet and where: Dan decides later.
