# PRD: Security audit, TD-003 fix and deploy checklist

> Status: approved · 2026-11-29 · by mission hc-phase1b · Owner: product-manager · Backlog: M1 HC-16

## Problem
Phase 1 handles kids' data, mail and OAuth, and is L3. Review of HC-1 left TD-003: stand-in guards that fail open. Before Dan deploys, the code must be fixed, audited, and come with a checklist and rollback plan.

## Goal and success measure
Traces to GOAL non-functional/trust outcomes and docs/decisions/0003-threat-model.md. Success: no open high or medium finding at release, Dan has a step-by-step deploy checklist and a rollback plan.

## Users and user stories
- As Dan, I want a release I can trust with a clear checklist, so first deploy is routine.
- As a parent, I want my children's data protected from misconfiguration.

## Scope
1. **TD-003 first** (docs/TECH-DEBT.md): `src/env.ts` stand-in check fails closed when `ENVIRONMENT` is unset; `src/worker.ts` runs the stand-in-in-production check before serving static assets; `src/dev/server.ts` replaces the `startsWith` path check with a safe containment check. Tick TD-003.
2. **Security audit** via the `security-audit-run` skill; fix all high and medium findings; low findings logged in docs/TECH-DEBT.md.
3. **Deploy checklist** in docs/ (e.g. docs/DEPLOY-CHECKLIST.md): accounts, secrets and config names (no values), Cloudflare setup, Git integration, smoke tests, post-deploy checks.
4. **Rollback plan** in the same or a linked doc: how to revert a deploy, disable invites/ingest, revoke wall link, rotate secrets.

## Non-goals
- The actual production deploy; creating cloud resources or secrets.
- Push notifications, M2 items.
- Note: the Cloudflare account exists (Dan, 2026-11-29); the Git integration connection happens at first deploy, by Dan.

## Acceptance criteria
1. Given `ENVIRONMENT` unset, empty or unrecognised, when the worker or env check runs, then stand-in adapters are refused (fail closed) with a clear error.
2. Given a production environment with a stand-in adapter configured, when any request arrives (including for a static asset), then the check runs first and the request fails.
3. Given the dev server, when a request path uses `..`, encoded traversal or a sibling-prefix directory, then it is refused and only files under the served root are returned.
4. Given the audit run, then a report is saved (docs/), every high and medium finding has a fix and a test or is explicitly accepted by Dan in the report; none is silently dropped.
5. Given the checklist, then it lists every required secret and variable by name, the Git integration step marked "Dan, at first deploy", smoke tests for sign-in, digest, wall link and invite stand-in off/on, and a go/no-go list.
6. Given the rollback plan, then it covers: revert to the previous deploy, switching invites and ingest off, revoking the wall link, rotating the session and OAuth secrets, and who does each.
7. Given the repo, when searched, then no secret values or real addresses are committed.
8. Given the change, then `python3 scripts/metrics.py test` and `bash scripts/check.sh` pass and TD-003 is ticked.

## Risks and assumptions
- Riskiest: the audit finds a design-level issue too large for the milestone. Mitigation: park it with a clear reason, mark HC-16 blocked on Dan's accept/defer decision.
- Assumption: only static/offline review is possible here; no live probing of production.
- Assumption: the checklist is a Markdown doc under docs/, not a script.
- Assumption: rollback relies on Cloudflare previous-deployment revert plus feature switches that exist in config; if missing, the PRD's fix list adds them.
- Assumption: the audit runs after HC-12, HC-14 and HC-15 land so it covers the final surface.

## Size
M. After HC-12, HC-15 (and HC-19 should land first to avoid rework).

## Open questions
None blocking. Dan reviews the audit report and runs the actual deploy.
