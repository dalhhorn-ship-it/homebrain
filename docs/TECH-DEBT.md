# Tech debt register

> Known shortcuts and their cost; the dashboard reads this file plus automated signals (TODO/FIXME markers, oversized files, import cycles). Updated by `retro` and `engineering:tech-debt` audits.

Format: `- [ ] TD-NNN Title — impact: high|medium|low · effort: S|M|L · area: <area>` under **Open**; move to **Resolved** with `[x]` when paid down. A table with the header `Id | Severity | Item | Where | Size | Source | Status` is read too (severity major counts as high; a status starting with done/resolved/fixed/closed/dropped/wontfix/paid is closed; use `\|` or a code span for a literal pipe).

## Open
- [ ] TD-001 Template self-test `.factory/tests/test_size.py::TestOnThisRepo::test_criterion_5_print_has_a_size_row_and_alerts` fails in a bootstrapped project: it expects the template's own size alerts and its skip guard doesn't detect a project copy. Fix upstream in danfactory (skip unless template mode) — impact: low · effort: S · area: template
- [ ] TD-002 More template self-tests fail in this cloud project copy (test_pack.Bootstrap, test_guard_security.Secrets, test_guard_security.DeployBypasses, test_template.BashPolicy); they test the template's guards and bootstrap, not homebrain code. Check upstream in danfactory — impact: low · effort: S · area: template
- [ ] TD-003 HC-1 review notes: src/env.ts:30 stand-in check fails open when ENVIRONMENT is unset (make it fail closed); src/worker.ts:15-20 serves static assets before the stand-in-in-production check; src/dev/server.ts:33 startsWith path check (dev only). Fix by HC-16 — impact: medium · effort: S · area: security
- [ ] TD-004 Template acceptance.py discovered only Python tests; JUnit discovery added locally — upstream to danfactory — impact: medium · effort: S · area: template

## Resolved
