# PRD: Phase 1 foundation (walking skeleton, data foundation, parent sign-in)

> Status: approved · 2026-11-29 · by mission hc-phase1 · Owner: product-manager · Backlog: M1 HC-1, HC-3, HC-4

## Problem
Nothing exists yet to build on. Every later slice (triage, review queue, app, invites) needs a deployable app, one shared data model for Dates, Cards and summaries, and a login that lets only Dan and his partner in. Without these, each slice would invent its own storage and access rules, and kids' data could end up visible to the wrong audience.

## Goal and success measure
Traces to docs/GOAL.md (Dates/Cards/summaries/review queue; two-parent web app; kids' data privacy). Success: a green CI run on a fresh checkout, a served health route, a data layer that all later slices use without schema changes for their first version, and sign-in that rejects every address except the two allowlisted ones. All verifiable offline with stand-ins.

## Users and user stories
- As a parent, I want to open the app and sign in with my Google account so that only the two of us see our family data.
- As a parent, I want each task (Card) to have exactly one owner (Dan, Partner or Unassigned) so that there is no debate over who owns what.
- As a parent, I want dates tagged cockpit, family or work so that work calendars only ever get what belongs there.
- As Dan (builder), I want a single test command and CI so that every slice is gated the same way.

## Scope
**HC-1 Walking skeleton**
- App served (stand-in runtime locally; real preview URL is parked until a Cloudflare account exists), a health route returning status and version, CI running lint and tests, one documented test command (`python3 scripts/metrics.py test` wired to it).

**HC-3 Data foundation** (storage and access functions, no UI)
- **Date**: title, start/end (date or datetime, Europe/Amsterdam), all-day flag, kind (study day, holiday, birthday, event, deadline, other), child (optional), visibility (`cockpit` | `family` | `work`), source links, de-dup key, confidence, status (proposed, confirmed, rejected).
- **Card**: title, notes, due date (optional), exactly one owner of `Dan` | `Partner` | `Unassigned`, status (open, done), child (optional), source links.
- **Summary**: short Dutch text per source email, source link, child/group tags, linked Dates/Cards.
- **Review item**: points at a proposed Date/Card/Summary, reason, confidence, state (open, approved, edited, rejected).
- **Run report**: run id, started/finished, what was read, made, skipped, sent on, cost, errors (storage only; display is HC-8b).
- **Kids and groups**: Loui, Groep 6B; Edial, Groep 1/2B. Group mapping table (group name to kid) plus a **yearly rollover card**: a Card created each year (scheduled for 1 Aug) asking the owner to confirm the new groups, so the mapping is updated by hand, never guessed.
- **Source link**: reference to an email message id or import source (no email bodies stored in fixtures or the repo).
- **De-dup key**: deterministic key from kind + normalised title + start date + child; creating a Date with an existing key merges source links instead of inserting a second row.
- **Visibility levels**: `cockpit` = parents' app only, never in any calendar; `family` = family calendar and parents' personal calendars; `work` = may also go to Dan's work calendar (study days, school holidays, attended events).

**HC-4 Google sign-in**
- Sign-in with Google; allowed addresses come from configuration (a list of exactly the parents' addresses, supplied as a secret/env value). No addresses in the repo, fixtures use `parent-a@example.test`, `parent-b@example.test`.
- Sign-in provider is behind an interface; a stand-in provider is used in tests. Real Google OAuth client is parked until credentials exist.
- Session ends on sign-out; all app and API routes except health and sign-in require a session.

## Non-goals
- Any UI beyond health and sign-in/denied pages (app shell is HC-9).
- Real Google OAuth client or Cloudflare resources (stand-ins; parked).
- Roles or per-user permissions beyond "allowlisted parent".
- Login for Loui or Edial (GOAL non-goal).
- Triage logic, imports, calendar invites.

## Acceptance criteria
1. Given a fresh checkout, when the documented test command runs, then it exits 0 and prints a single summary line.
2. Given the app running locally, when `GET /health` is called without a session, then it returns 200 with `status: ok` and a version field, and no data.
3. Given CI configuration, when it runs on a push, then lint and tests are executed and a failing test makes the run fail.
4. Given a Card, when it is created without an owner, then owner is `Unassigned`; when created with owner `Mum` or two owners, then it is rejected.
5. Given a Date, when created with visibility not in {cockpit, family, work}, then it is rejected; with no visibility given, it defaults to `cockpit`.
6. Given a Date exists with de-dup key K, when another Date with the same kind, normalised title (case, whitespace, punctuation insensitive), start date and child is created from a different source, then one row remains and it holds both source links.
7. Given group mapping "Groep 6B" and "Groep 1/2B", when a newsletter tag "6B" or "groep 1/2B" is resolved, then it maps to Loui and Edial respectively; an unknown group resolves to no child and raises a review item.
8. Given the rollover date (1 Aug) in a test clock, when the rollover job runs, then exactly one open Card "Bevestig nieuwe groepen" exists for the owner; running it again the same year creates no second card.
9. Given a Summary, Review item and Run report written through the storage layer, when read back, then all fields round-trip, and a Run report with errors keeps the error list.
10. Given the stand-in sign-in provider returning `parent-a@example.test` (configured allowlist), when sign-in completes, then a session exists and protected routes return 200.
11. Given the stand-in provider returning an address not in the allowlist, when sign-in completes, then no session is created, protected routes return 401/redirect, and a generic denied page shows (no hint which addresses are allowed).
12. Given the allowlist config is empty or missing, when anyone signs in, then access is denied (fail closed).
13. Given the repo, when scanned, then no real email address, secret, or child data appears (check script passes).
14. Given a request without session to any protected API route, when made, then it returns 401 and no data.

## UX / behaviour notes
- Denied page and sign-in page in Dutch ("Geen toegang"); no stack traces or allowlist hints.
- Case-insensitive address comparison; whitespace trimmed.
- Times stored unambiguous, rendered in Europe/Amsterdam; all-day dates have no time-zone drift.

## Risks and assumptions
- Riskiest: the data model is too thin or wrong for triage (HC-6) and calendar invites (HC-11). Mitigation: fields above come from GOAL and the reference PRD; schema changes are allowed by migration, tests pin the contract.
- Assumption: Cloudflare Workers + D1 (OPERATING-MODEL default); storage tests run against a local stand-in with the same schema. Real preview URL parked.
- Assumption: Google OAuth parked; the provider interface plus stand-in cover acceptance. Allowlist is read from an env/secret named by the architect.
- Assumption: Owner "Partner" is a label, not a login identity; mapping of address to owner (Dan vs Partner) is config, not repo content.
- Assumption: rollover date is 1 Aug (start of the Dutch school year window); owner of the rollover card is Dan.
- Assumption: de-dup key excludes time of day, so a newsletter date and an imported date for the same day merge.
- Assumption: Summaries are Dutch free text; language is not enforced at storage level.

## Effort and sequencing
Size M overall (HC-1 S, HC-3 M, HC-4 S). Technical foundation lane, first in M1. Slices: (1) skeleton + test command + CI + health, (2) data layer with de-dup and rollover, (3) sign-in with stand-in and allowlist. HC-2 threat model runs in parallel and may tighten sign-in and visibility rules.

## Open questions
None blocking (mission mode). To confirm with Dan later: real address-to-owner mapping, rollover card owner, preferred preview URL/domain.
