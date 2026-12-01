# PRD: Instellingen — "Kanban" column (what becomes a Taken card)

> Status: approved · 2026-12-01 · by user in chat ("akkoord") · Owner: product-manager · Backlog: M6 / HC-51 · Extends HC-38 (docs/specs/settings-channel-toggles.md, ADR 0017)

See docs/reference/settings-kanban-channel.md for what exists today (code survey), risks and the technical contract locked by the acceptance tests.

## Problem
Dan (2026-12-01): "toetsoefenen is overwhelming in kanban, toetsdeadlines niet. dus maak dat optional". Every test from a mail gets three practice cards (HC-36), so a few tests fill the Taken board. Today nothing can be switched off; the "Wat gaat waarheen" matrix only covers Agenda, Wandscherm and Weekmail.

## Goal and success measure
GOAL: a calm overview, parent-controlled. Success: Dan switches "Oefenen" off in the Kanban column, the next test mail adds the test to the calendar but no practice cards, and nothing else changes.

**User stories**
- As a parent, I want to stop practice cards from filling the board while keeping the test date.
- As a parent, I want nothing to change until I flip a switch, and one way back to standard.

## Scope (recommendations)
- **Column:** a fourth channel "Kanban" (id `kanban`), after Weekmail. Helper line: "Kanban: geldt voor nieuwe kaarten uit mail. Bestaande kaarten blijven staan."
- **Rows with a switch:** Taken, Oefenen, Meenemen only. All date rows and Schema show "–" (they never create cards), like Agenda for Schema. Toetsen and Deadlines therefore stay as they are; "Oefenen" is the separate row that lets Dan drop practice cards and keep tests.
- **Defaults:** all three on (today's behaviour).
- **Off means:** the mail triage no longer creates cards of that type (Oefenen: no practice cards when a test arrives; Taken: no "card" items; Meenemen: no "bring" items). The date of the test is still created. Practice top-up skips Oefenen too.
- **Existing cards:** untouched and still visible (no hiding, no deleting), like the Agenda note. Switching back on does not backfill; the existing practice top-up (manual) is the way to fill gaps.
- **Not gated (explicit or admin):** cards Dan ticks in + Plan, cards created by hand, the rollover reminder and the Drive-drop task. Assumption: a switch gates what the system adds by itself.
- **Skipped items are counted** in the triage run result ("overgeslagen door instelling") so a dropped mail item is traceable.
- **Storage:** reuse `calendar_settings` with `calendar = 'kanban'`, `kind` in taak/oefenen/meenemen; absent row = default on. No new migration (audit table exists). Old code ignores the unknown value (ADR 0017).
- **Standaard herstellen:** also deletes the `kanban` rows (one confirm, one log entry, as today).
- **Audit:** each flip is logged in "Wijzigingen" ("Oefenen in Kanban: aan → uit"), same table and 20-line view.
- **UI:** the matrix gets a fourth column (grid and phone card); switch `role="switch"`, name "Oefenen in Kanban", 44 px, as in HC-38.

## Non-goals
Per-kid or per-test overrides; hiding or archiving existing cards; filters on the board itself; gating manual or + Plan cards; deleting cards when a switch goes off; changing practice moments (HC-36 rule); backfilling on switch-on; new channels beyond Kanban.

## Acceptance criteria
1. Given a fresh install, when the matrix loads, then Kanban shows Taken, Oefenen, Meenemen on; every other row shows "–" (not interactive); a mail with a test, a card and a bring item creates exactly what it did before.
2. Given Oefenen off, when a mail with a test arrives, then the test date is created, no oefenen card is created, and the run result counts the skipped practice cards.
3. Given Taken off, when a mail has a "card" item, then no taak card is created; given Meenemen off, no meenemen card from a "bring" item. Other types are unaffected.
4. Given a type off, then existing cards of that type stay on the Taken board, in the wall and the mails, unchanged.
5. Given Oefenen off, when practice top-up runs, then it creates no cards.
6. Given any switch off, then a card saved through + Plan, a card created by hand, the rollover reminder and the Drive-drop task are still created.
7. Given a switch is turned back on, then new mails create cards again and nothing is created retroactively.
8. Given PUT /settings/channels with channel `kanban` and a date row or Schema, then 400 and nothing stored; with Taken/Oefenen/Meenemen and a boolean, 200; unauthenticated 401.
9. Given a flip, then a change-log entry (who, when, row, kanban, old, new) shows under the matrix.
10. Given "Standaard herstellen" is confirmed, then Kanban cells return to on and one log entry records it.
11. Given the phone width, then each row card shows its Kanban switch with the accessible name "<rij> in Kanban"; Space toggles it; a failed save reverts with a message (as HC-38 ACs 6-7).
12. Given Agenda, Wandscherm and Weekmail, then their behaviour and stored data are unchanged.

## Decided (Dan agreed all recommendations, 2026-12-01)
1. Should + Plan pre-tick or hide oefenen cards when Oefenen is off (recommended: no, it is Dan's explicit choice)?
2. Keep Taken and Meenemen switches (recommended: yes, same column) or only Oefenen?
3. Should switching Oefenen off also hide the open practice cards already on the board (recommended: no)?

