# PRD: Merge gate reads trailers from the whole commit message

> Status: approved · 2026-11-29 · by Dan ("approve" in chat) · Owner: product-manager · Backlog: M1 HC-21

## Problem
The first CI run on PR #1 (claude/confident-maxwell-mcc7n6 to main, 124 commits) fails the gate although every landing passed locally.
1. `scripts/gate.py:126` reads `Review:` and `Acceptance-Change:` only from git's last trailer paragraph. Our commits put them above a blank line and the Co-Authored-By/Claude-Session lines, so they read as missing (Acceptance-Change: ed010fb, 2d35e38, 7616d7e; Review: c048efc). `PRD-Exempt` and `Refs` are already read from anywhere.
2. 78c37c5 (retired never-admitted tests, manifest edit) has no Acceptance-Change.
3. Security false positive: `tests/acceptance/hc-phase1-triage/triage.test.ts:184` (a fixture string assigned to a variable named `secret`) matches the secret-assignment rule (`scripts/gate_checks.py:50-67`).

## Goal and success measure
Trustworthy merge gate (tooling, no GOAL change). Success: gate `--base 2763975` passes on the PR head with no check loosened.

## Users and user stories
- As Dan, I want CI to fail only on real violations, so a green PR means something.
- As the agent, I want trailer placement to not matter, so co-author lines cannot hide a trailer.

## Scope
1. `Review:` and `Acceptance-Change:` read from any line of the commit message (same rule as PRD-Exempt/Refs), with unit tests.
2. 78c37c5 recorded as a dated, sha-pinned allowlist entry in factory.json, reason "retired never-admitted superseded tests". Chosen over a general "removing never-admitted tests is allowed" rule because it is narrower: one commit, no new standing exemption.
3. Rename the fixture variable in the triage acceptance test (commit carries `Acceptance-Change: hc-phase1-triage`).
4. ADR in docs/decisions/ recording the rule change.
5. From now on commit messages keep trailers in the final paragraph.
6. Assumption: ported to the danfactory template in a separate session.

## Non-goals
- Loosening any other check; blanket `security_ignore` for tests/acceptance.

## Acceptance criteria
1. Given the PR head, when the gate runs with `--base 2763975`, then it passes.
2. Given a commit with `Review:` or `Acceptance-Change:` above the co-author paragraph, when the gate runs, then the trailer is recognised.
3. Given a commit changing tests/acceptance without `Acceptance-Change`, when the gate runs, then it still fails.
4. Given a real-looking secret in a non-test file, when the security check runs, then it is still flagged.
5. Given 78c37c5, then it passes only through its pinned allowlist entry; the same change in another sha fails.
6. Given the change, then `python3 scripts/metrics.py test` and `bash scripts/check.sh` pass.

## Risks and assumptions
- Looser parsing lets a trailer-like line in a message body count. Accepted: same trade-off as PRD-Exempt/Refs; the ADR records it.
- Rewriting history is not an option (PR already open), hence the allowlist.

## Size
S.

## Open questions
None blocking.
