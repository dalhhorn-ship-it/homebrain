# Tech debt register

> Known shortcuts and their cost; the dashboard reads this file plus automated signals (TODO/FIXME markers, oversized files, import cycles). Updated by `retro` and `engineering:tech-debt` audits.

Format: `- [ ] TD-NNN Title — impact: high|medium|low · effort: S|M|L · area: <area>` under **Open**; move to **Resolved** with `[x]` when paid down. A table with the header `Id | Severity | Item | Where | Size | Source | Status` is read too (severity major counts as high; a status starting with done/resolved/fixed/closed/dropped/wontfix/paid is closed; use `\|` or a code span for a literal pipe).

## Open
- [ ] TD-003 HC-1 review notes: src/env.ts:30 stand-in check fails open when ENVIRONMENT is unset (make it fail closed); src/worker.ts:15-20 serves static assets before the stand-in-in-production check; src/dev/server.ts:33 startsWith path check (dev only). Fix by HC-16 — impact: medium · effort: S · area: security
- [ ] TD-004 Template acceptance.py discovered only Python tests; JUnit discovery added locally — upstream to danfactory — impact: medium · effort: S · area: template

## Resolved
- [x] TD-001 Template self-test test_size criterion 5 expected template size alerts. Resolved: asserts alerts only when factory.json has no project name (template mode).
- [x] TD-002 Template self-tests ran guards against this repo's active mission and the pack snapshot ran this project's toolchain. Resolved: guard tests use an empty temp project dir; test_pack snapshot blanks factory.json commands.
