# PRD: Rebrand product text to "Parent OS"

> Status: approved · 2026-11-29 · by mission hc-phase1b · Owner: product-manager · Backlog: M1 HC-19

## Problem
The product is now called Parent OS (id `parent-os`), but the app, digest and invites still say "Home Copilot". Parents and work colleagues see the old name.

## Goal and success measure
Traces to GOAL (product identity, quiet and trustworthy surfaces). Success: no user-visible "Home Copilot" anywhere a parent or invite recipient can see.

## Users and user stories
- As a parent, I want the app, Sunday digest and invites to carry one consistent product name.

## Scope
- Replace user-facing text "Home Copilot" with "Parent OS" in `src/` and `public/`: page titles, headers, manifest/name strings, sign-in screen, digest subject and body, invite titles/descriptions, error pages.
- Product id in text/config where it is user-visible is `parent-os`.
- Tests and fixtures that assert the old name are updated.

## Non-goals
- Data, database, route, cookie, env var or repo/package renames; no migration.
- Editing docs/reference or history (ADRs, retros, old PRDs, LEARNINGS).
- New logo or visual design.

## Acceptance criteria
1. Given the repo, when searching `src/` and `public/` for "Home Copilot" (case-insensitive, also "HomeCopilot" in strings), then no user-facing string matches; any remaining match is an identifier or comment listed in a short allowlist in the test with a reason.
2. Given the Sunday digest rendered, then subject and body contain "Parent OS" and not "Home Copilot".
3. Given an invite built for any calendar, then title/description/organizer text contain no "Home Copilot"; work invites still contain no child details.
4. Given the app shell, sign-in page and wall/print pages, then the visible title and header read "Parent OS".
5. Given existing routes, API paths and stored data, then none changed (route tests and data tests pass unchanged).
6. Given `docs/reference` and history docs, then they are untouched.
7. Given `python3 scripts/metrics.py test` and `bash scripts/check.sh`, then both pass.

## Risks and assumptions
- Riskiest: breaking a string that code matches on (e.g. a stored label or system_key). Mitigation: change display strings only; acceptance 5.
- Assumption: display name is "Parent OS" (with space), id `parent-os`.
- Assumption: Dutch copy has no translated variant of the name.
- Assumption: wall and print pages (HC-14/15) follow this once built; order does not matter, the grep test covers both.

## Size
S.

## Open questions
None blocking.
