# Retired suite: calendar-kind-settings (HC-23)

Retired on 2026-11-30 at the user's explicit yes in chat. The checkbox screen and the
`/settings/calendars` routes were replaced by the settings matrix of HC-38
(docs/specs/settings-channel-toggles.md, ADR 0017). Of the 13 tests, 11 rules are covered by
tests in `tests/acceptance/settings-channel-toggles/` and 2 were superseded by that PRD
(per-parent personal rows; three calendar blocks with checkboxes).

This file also keeps the directory present: `scripts/gate.py` reads a removed protected
directory as "dirty" (git prints a warning for the missing path).
