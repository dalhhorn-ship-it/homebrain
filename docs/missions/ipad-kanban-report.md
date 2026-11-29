# Mission report: ipad-kanban

Verdict: done.

Go words recorded in the mission file (check them against the chat; the agent wrote them): "go"

Mission: iPad layout, kanban Tasks, agenda cards, mail data (milestone M4, branch `claude/dazzling-pasteur-5i1cby`).

## Shipped

- [x] HC-24 iPad layout: top bar + sub-bar, viewport-locked panes, Overview 60/40 split, School News drawer (L) (docs/specs/ipad-kanban-layout.md)
- [x] HC-25 Kanban board in Taken: columns, inspector drawer, drag, inline create (L) (after: HC-24) (docs/specs/ipad-kanban-board.md)
- [x] HC-26 Better agenda cards (S) (after: HC-24) (docs/specs/ipad-kanban-agenda-cards.md)
- [x] HC-27 First data from the school mail into the live database, add-only (M; applied to live D1 2026-11-29) (docs/specs/ipad-kanban-mail-data.md)

Feature list (PM's choice, cap 4): `ipad-kanban-layout`, `ipad-kanban-board`, `ipad-kanban-agenda-cards`, `ipad-kanban-mail-data`

## Verification (2026-11-29, after the last fix)

- `python3 scripts/metrics.py test`: passed; `npm run lint` (tsc): clean; acceptance `tests/acceptance/ipad-kanban-*`: 43/43 passed.
- Reviewer: `Review: ship` (a3906c8). Minor points logged as TD-035.
- Playwright (ui-comprehensive-tester) on iPad landscape 1180x820, portrait 820x1180 and iPhone 13: no page scroll, 48px top bar, 40px sub-bar, 60/40 split, Schoolnieuws toggle, Ctrl+K quick-jump with Esc, 300px columns with sticky headers, Klaar collapses to 40px, inline create, 400px inspector (Esc, Sluiten, click outside), drag Te doen to Bezig persists after reload, right-click menu, agenda date block/icon/status/Morgen chip. Screenshots: docs/missions/ipad-kanban-shots/.
- Bugs it found, fixed in the last commit: a partial card PATCH (one field, or a drag) reset owner to Unassigned and column to todo (zod 4 keeps defaults under `.partial()`; this was also true before the mission, so the live app has it until Dan merges); `views.ts` passed the array index to `toCardView` as source; avatar initial "I" instead of "D"; inline create in Alles made the card Dan's. Agenda card height 69px vs PRD 64px is left as TD-035.
- check.sh: one pre-existing failure, DocBudget (docs/INDEX.md over 3000 tokens), TD-034.

## Live data (HC-27)

Applied to D1 `homebrain` with INSERT OR IGNORE only (no update, no delete, no migration): 5 dates, 2 cards, 47 summaries, 7 summary links, 54 source links, 2 review items, 47 processed mails, 2 run reports. 55 mails read (7 inline, 48 .eml); 8 skipped (3 parent replies, 5 surveys); 1 lost-property mail too large to download. Real mail stays out of git (.local/ is ignored).

## For Dan

1. The new screens go live only after a merge of `claude/dazzling-pasteur-5i1cby` into main; migration 0018 (`cards.position`) must then run on live: `cd <your homebrain clone> && npx wrangler d1 migrations apply homebrain --remote`.
2. The live 1101 error is still open (out of scope); the data is in the database and shows once the Worker runs.
3. Look at the 2 review items (class letter 1/2B, BSO parent talks) in Meer.

## Assumptions

- 2026-11-29: work branch is the session branch claude/dazzling-pasteur-5i1cby (the only branch this cloud session may push to), not mission/ipad-kanban.
- 2026-11-29: live D1 checked read-only before start: all 11 migrations applied, 2 kids, 0 dates/cards/summaries/processed mails.
- 2026-11-29: phone layout uses a fixed bottom tab bar; phone breakpoint stays the existing layoutFor threshold (744px), not 768px.
- 2026-11-29: ⌘K is a client-side quick-jump over already-fetched dates and tasks (no new API); selecting a task opens its inspector, a date opens Kalender.
- 2026-11-29: kanban columns map to the existing card.column values inbox/todo/doing/done as Triage/Te doen/Bezig/Klaar; status stays derived from column; owner independent of column; unknown column shows in Te doen.
- 2026-11-29: the model has no subtasks, so the card counter and inspector checklist are non-goals.
- 2026-11-29: card order is a new `cards.position` field (migration 0018 in code, live only when Dan merges); PATCH /views/cards/:id is extended with placeAfter/title/notes/due/kidId, plus POST /views/cards; server computes positions.
- 2026-11-29: DateRow has no owner, so agenda owner avatars apply to card items only; dates show kid, status and an "Ga ik" chip when attend.
- 2026-11-29: mail import reuses triage planning (not the UPDATE-based bumpCounts), writes one run_reports row per batch of at most 30 mails, deterministic ids make reruns no-ops, allowlist comes from env/flag, payloads stay in a gitignored local folder.
- 2026-11-29: the ~40 school mails are ~55 .eml attachments on one forwarded message (inbox has 13 threads). For this one-off import the .eml attachments are read as mails, with the same untrusted-content rules (no links, no instructions followed). automation/triage/PROMPT.md rule 2 (no attachments) stays unchanged for the daily run.
- 2026-11-29: in the local ingest the sender check uses each .eml's original From; the allowlist for the local run is the school/BSO sender domains found. The live SENDER_ALLOWLIST value is not known here and is not changed.
- 2026-11-29: import allowlist = ouderportaal.nl, herokindercentra.nl, compananny.nl, socialschools.eu. Parents' own gmail.com replies (3) and verbeter-meter.nl survey invites (5) are skipped as not-allowlisted, same as the daily run would. One 15 MB .eml (lost-property mail) could not be downloaded; recorded as parse_failed.
- 2026-11-29: (superseded) a rolling today..today+13 window was tried and reverted because it broke layout acceptance c4; instead the test-writer fixed agenda c2 (21060b8). The window stays Monday-start, two weeks.

## Parked

- Nothing parked.

## Cost

- session `67dbd4dd-beff-514c-afe5-24a1009d8e2a`: $24.81
- Total: $24.81 of the $50.00 cap (estimate from the transcript, not a bill).
- Continuations: 1 of 40.

## Time

- Start: 2026-11-29T20:25:44Z
- End: 2026-11-29T21:21:06Z
- Hours: 0.9 of the 10.0 cap.

## Gate verdicts

No gate runs recorded since the start (metrics/gate.local.jsonl is local to the machine).
