# Handoff — 2026-12-01 — HC-51 BSO approval shown in agenda (tests being written)

## Task
Dan: "zorg als een BSO aanvraag in de email goedgekeurd is dat je ook in de agenda duidelijk benoemt dat hij goedgekeurd is!" (screenshot: "Extra BSO-opvang Edial" 21 dec stays "Voorstel").

## State
- PRD docs/specs/bso-approval-in-agenda.md approved 2026-12-01 (Dan "ok"), backlog HC-51 [~]. Commits 14ce398, c9776ba on claude/friendly-lamport-9s90ns (pushed).
- In progress: test-writer writing tests/acceptance/bso-approval-in-agenda/ (not admitted, not committed). Interface names it picks (approvedAt, approve/unapprove routes) must be followed by the builder.
- Older branch claude/beautiful-babbage-m13cia (HC-40..42, migration 0027) still waits for Dan's push yes; see git log there. This branch is from main.

## Decisions (and why)
- Triage `change` action `approved`; conf >= 0.7 auto-approves, below -> review "Goedgekeurd?". No match -> summary review, no new Date.
- Match: exact normalised title + date (+kid), else the only non-rejected Date that day (+kid) whose title has "bso"/"opvang"; >1 candidate = no match. (approval mails rarely repeat the title)
- Manual "Markeer als goedgekeurd" / "Goedkeuring weghalen" (for already-processed Edial mail). Rejections: later slice.
- UI pill "✓ Goedgekeurd" beats "Bevestigd"; month grid ✓.

## Next steps
1. Review test-writer output; second reading (fresh developer from PRD only, in worktree) then `python3 scripts/acceptance.py admit bso-approval-in-agenda --reference-dir DIR`.
2. developer builds: proposal schema + handleChange (src/features/triage/domain/triage.ts:331), migration (next free number in migrations/), date view field, routes, UI src/ui/components.tsx:84 + month grid, automation/triage/PROMPT.md:36.
3. Tests `python3 scripts/metrics.py test`, `bash scripts/check.sh`, reviewer, tick HC-51, docs-sync.
4. Live: new migration must be applied before deploy; push to main only with Dan's yes.

## Watch out
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
- Never edit tests/acceptance/** after admit; never hand-write admitted entries.
