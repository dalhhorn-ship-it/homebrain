# PRD: Parent sign-in via Cloudflare Access

> Status: approved · 2026-11-29 · by mission hc-connectors · Owner: product-manager · Backlog: M1 / HC-20b · ADR: docs/decisions/0007-connector-delivery.md

## Problem
The app only has a stand-in sign-in. ADR 0003 planned Google sign-in via an OAuth client, which Dan does not want to create. The app is internet-facing and holds children's school information, so only the two parents may get in.

## Goal and success measure
Only the two parents sign in, with their email and a one-time code (GOAL: app login for the two parents only; risk profile: internet-facing behind a login).
Done when a non-allowlisted person or a forged token never reaches app data, and both parents can sign in.

## Users and user stories
- As a parent, I want to sign in with my email and a one-time code so that nobody else can see our data.
- As Dan, I want the stand-in sign-in impossible in production.

## Scope
1. Cloudflare Access in front of the app with an allowlist of the two parents' emails and one-time PIN.
2. The app verifies the Access token (signature, audience, expiry) and checks the email against its own two-parent allowlist.
3. Fails closed on any problem. The stand-in sign-in stays dev-only.
4. Automation paths (outbox, wall) keep working via bypass or service-token rules, documented in docs/DEPLOY-CHECKLIST.md.

## Non-goals
- No Google OAuth client. No creating the Access app in this mission (setup notes only).
- No roles beyond the two parents; no child logins.

## Acceptance criteria
(Testable offline with a fake Access issuer and test keys.)
1. Given a request with a valid Access token for an allowlisted parent, when it reaches the app, then the parent is signed in as that person.
2. Given a missing, expired, wrong-audience or badly signed token, then the answer is 401 and no data is returned.
3. Given a validly signed token for an email not on the two-parent allowlist, then the answer is 403.
4. Given the key set cannot be fetched or is empty, then the request is refused (fail closed).
5. Given `ENVIRONMENT=production`, when the stand-in sign-in is configured, then requests are refused (T15 stays).
6. Given the outbox and wall paths, then they are not reachable with a parent Access token alone and keep their own credential rules.

## UX / behaviour notes
- Parents see the Cloudflare code screen, then the app. Errors show a plain Dutch "geen toegang" page without details.

## Risks and assumptions
- Cloudflare Access config lives outside git (ADR 0003 option 3 drawback); documented in docs/DEPLOY-CHECKLIST.md.
- Assumption (mission): the allowlist of two emails is app configuration, not hard-coded, and is checked in both Cloudflare and the app.
- Assumption (mission): the Access app itself is created by Dan after the mission; tests use fakes only.

## Effort and sequencing
**S/M**, technical foundation needed before go-live. Second after HC-20a (riskiest first); can run in parallel. Depends on ADR 0007.

## Open questions
None.
