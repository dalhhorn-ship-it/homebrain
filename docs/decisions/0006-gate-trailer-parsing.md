# 0006 — Gate reads Review and Acceptance-Change from the whole message (HC-21)

> Status: accepted · 2026-11-29 · by Dan (PRD docs/specs/gate-trailer-parsing.md)

## Context
`scripts/gate.py` read `Review:` and `Acceptance-Change:` only from git's last trailer paragraph, while `Refs` and `PRD-Exempt` were read from anywhere. Our commits put them above the Co-Authored-By/Claude-Session lines, so CI on PR #1 reported them missing. Commit 78c37c5 retired never-admitted tests (manifest edit) without a trailer, and a fixture variable named `secret` in a triage acceptance test tripped the secret scanner.

## Decision
- `Review:` and `Acceptance-Change:` count from any line below the subject (`all_trailers` in scripts/gate.py). The subject line never counts.
- `gate.protected_allow` in factory.json lists dated, full-sha-pinned commits that the protected check accepts without a trailer. Only 78c37c5 is listed ("retired never-admitted superseded tests"). It affects no other check.
- The fixture variable is renamed (`mailText`); `security_ignore` is not widened.
- New commits keep all trailers in the final paragraph.

## Consequences
- Accepted risk: a trailer-like line in a message body now counts, the same trade-off as Refs/PRD-Exempt. Protected paths still need an approved-PRD slug, so a stray line cannot name an unapproved PRD.
- The allowlist is narrow (one sha) and cannot be reused by another commit; history is not rewritten.
- Tests: .factory/tests/test_gate.py (Protected, LooseTrailers, Security).
