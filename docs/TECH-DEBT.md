# Tech debt register

> Known shortcuts and their cost; the dashboard reads this file plus automated signals (TODO/FIXME markers, oversized files, import cycles). Updated by `retro` and `engineering:tech-debt` audits.

Format: `- [ ] TD-NNN Title — impact: high|medium|low · effort: S|M|L · area: <area>` under **Open**; move to **Resolved** with `[x]` when paid down. A table with the header `Id | Severity | Item | Where | Size | Source | Status` is read too (severity major counts as high; a status starting with done/resolved/fixed/closed/dropped/wontfix/paid is closed; use `\|` or a code span for a literal pipe).

## Open
- [x] TD-003 HC-1 review notes: src/env.ts:30 stand-in check fails open when ENVIRONMENT is unset (make it fail closed); src/worker.ts:15-20 serves static assets before the stand-in-in-production check; src/dev/server.ts:33 startsWith path check (dev only). Fix by HC-16 — impact: medium · effort: S · area: security — fixed in HC-16: fail-closed env check, check before assets, relative() containment
- [ ] TD-004 Template acceptance.py discovered only Python tests; JUnit discovery added locally — upstream to danfactory — impact: medium · effort: S · area: template
- [ ] TD-005 Review nits wave 3: HC-5 unknown_group review item stays open after the group resolves; HC-6 30-mail cap check is read-then-write (can exceed by 1 with concurrent submits) and a partial write before a throw could duplicate on retry; HC-9 PATCH/tick use raw SQL inside the feature instead of the store — impact: low · effort: S · area: domain
- [ ] TD-006 Runs API (src/features/runs/details.ts runExtras) does up to 3 queries per link × 200 links × 50 runs per poll; batch or cap. Review items show raw reason codes in titles — impact: low · effort: S · area: performance
- [ ] TD-007 HC-10 added projects/project_cards tables and routes beyond the PRD (inside its paths); keep or trim after Phase 1 — impact: low · effort: S · area: scope
- [ ] TD-008 Nothing creates the "Wie gaat er?" attend card (system_key attend|<dateId>) yet, so workBusyTarget never fires in production until a producer exists (HC-12) — impact: medium · effort: S · area: scope
- [ ] TD-009 workBusyTarget checks the start time only: an event starting before close but running past it is busy; one starting at/after close is not (HC-12) — impact: low · effort: S · area: scope
- [ ] TD-010 Wall failed-attempt rate limit (src/features/wall/server.ts:15-30) lives in isolate memory, so it resets per isolate; the 192-bit token makes guessing infeasible anyway. Move to a Cloudflare rate-limit binding if the wall ever gets more surface (HC-16 audit) — impact: low · effort: S · area: security
- [ ] TD-011 App sets no Strict-Transport-Security header (src/platform/app.ts:17); relies on the Cloudflare zone HTTPS/HSTS setting. Check after first deploy, add the header if the zone does not set it (HC-16 audit) — impact: low · effort: S · area: security
- [ ] TD-012 CSP keeps `style-src 'unsafe-inline'` (inline style attributes in the UI, inline `<style>` in the loui-week print page). Scripts stay `'self'` only, so this is style-injection only (HC-16 audit) — impact: low · effort: M · area: security
- [ ] TD-013 AUTOMATION_TOKEN strength is not enforced in code (ADR 0003 T4 says 32+ random bytes); a short token would be accepted. Refuse tokens under 32 chars at the automation guard (HC-16 audit; DEPLOY-CHECKLIST says `openssl rand -base64 32`) — impact: low · effort: S · area: security
- [ ] TD-014 ADR 0003 drift: T4 says automation bodies <= 32 KB (code MAX_BODY_BYTES 100 KB), T2 says <= 10 items per mail and bullets <= 160 chars (code 40 items, 300 chars). Align code or ADR (HC-16 audit) — impact: low · effort: S · area: security
- [ ] TD-015 /auth/dev-login (src/features/views/server.ts:87) only checks ENVIRONMENT=development; with ENVIRONMENT=development and AUTH_PROVIDER=standin on a deployed Worker anyone could sign in as parent A. Also require AUTH_PROVIDER=standin and a localhost host (HC-16 audit) — impact: low · effort: S · area: security
- [ ] TD-016 App-zone JSON bodies (plan, review, views, wall link) are read with c.req.json() without a size cap; only signed-in parents can send them (HC-16 audit) — impact: low · effort: S · area: security

## Resolved
- [x] TD-001 Template self-test test_size criterion 5 expected template size alerts. Resolved: asserts alerts only when factory.json has no project name (template mode).
- [x] TD-002 Template self-tests ran guards against this repo's active mission and the pack snapshot ran this project's toolchain. Resolved: guard tests use an empty temp project dir; test_pack snapshot blanks factory.json commands.
- [ ] TD-017 HC-16 review: scrubLinks (src/features/triage/domain/triage.ts) uses a fixed TLD list: goo.gl/x, evil.test/pay survive; "info (at) evil.nl" / "info[at]evil.nl" only partly scrubbed. Use a generic label.tld/path pattern. — impact: low · effort: S · area: security
- [ ] TD-018 HC-16 review: scrub false positives when a period lacks a following space (".Me", ".Nl" scrubbed), and "[link verwijderd]" can push a title slightly past its length cap. — impact: low · effort: S · area: quality
