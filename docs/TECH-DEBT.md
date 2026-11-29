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

## Resolved
- [x] TD-001 Template self-test test_size criterion 5 expected template size alerts. Resolved: asserts alerts only when factory.json has no project name (template mode).
- [x] TD-002 Template self-tests ran guards against this repo's active mission and the pack snapshot ran this project's toolchain. Resolved: guard tests use an empty temp project dir; test_pack snapshot blanks factory.json commands.
