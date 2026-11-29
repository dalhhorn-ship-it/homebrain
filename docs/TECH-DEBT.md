# Tech debt register

> Known shortcuts and their cost; the dashboard reads this file plus automated signals (TODO/FIXME markers, oversized files, import cycles). Updated by `retro` and `engineering:tech-debt` audits.

Format: `- [ ] TD-NNN Title — impact: high|medium|low · effort: S|M|L · area: <area>` under **Open**; move to **Resolved** with `[x]` when paid down. A table with the header `Id | Severity | Item | Where | Size | Source | Status` is read too (severity major counts as high; a status starting with done/resolved/fixed/closed/dropped/wontfix/paid is closed; use `\|` or a code span for a literal pipe).

## Open
- [ ] TD-001 Template self-test `.factory/tests/test_size.py::TestOnThisRepo::test_criterion_5_print_has_a_size_row_and_alerts` fails in a bootstrapped project: it expects the template's own size alerts and its skip guard doesn't detect a project copy. Fix upstream in danfactory (skip unless template mode) — impact: low · effort: S · area: template

## Resolved
