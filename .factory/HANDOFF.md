# Handoff — 2026-12-01 — HC-53 BSO approval in agenda: done on branch, waiting for Dan's push yes

## Task
Dan: when a BSO request is approved by mail, the agenda must clearly say "Goedgekeurd".

## State
- HC-53 done and ticked on claude/friendly-lamport-9s90ns (pushed): PRD docs/specs/bso-approval-in-agenda.md approved; build 102d930, review fixes 8968cb4, reviewer `Review: ship`; 12/12 acceptance admitted (second reading); `check.sh` ok (659 passed); unit tests green.
- Not on main. Push to main needs Dan's yes (squash, `Review: ship`, gate.py first). Migration 0029 (dates.approved_at) must be applied live BEFORE that deploy.
- Older branch claude/beautiful-babbage-m13cia (HC-40..42, migration 0027) also still waits for Dan's yes; this branch is from main, check which migrations main already has before applying.

## Decisions
- Triage change action `approved`; conf >= 0.7 auto-approves; below -> review "Goedgekeurd?"; unresolved date or >1 live match -> summary review; rejected Date never overwritten (route 409).
- Manual POST /api/app/dates/:id/approve|unapprove, buttons on Kalender rows only (TD-058). Moving a Date's start clears approved_at.
- Admit with a migration: migrations load from cwd, so admit from a pre-build worktree with the new migration copied in (see commit messages b4c6d32 and the guard-test admit).

## Next steps
1. Dan: yes to push? Then apply 0029 live, push, deploy-watcher in background.
2. After live: Dan taps "Markeer als goedgekeurd" on Extra BSO-opvang Edial (21 dec).
3. TD-058 (Mijn week / wall show no status pill; Overzicht no buttons) if Dan wants it.

## Watch out
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&` (his local clone path still unknown: ask once).
- Never edit admitted tests/acceptance/**; never hand-write admitted entries.
