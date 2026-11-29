# PRD: First data from the school mail (add-only import)

> Status: approved · 2026-11-29 · by mission ipad-kanban · Owner: product-manager · Backlog: M4 / HC-27

## Problem
The live database `homebrain` is empty (0 dates, cards, summaries, processed mails), so the new screens show nothing. About 40 school and BSO mails sit in the assistant inbox, and the daily triage has not yet run on them.

## Goal and success measure
GOAL.md: school mail turns into dates, tasks and summaries without the parents reading it all. Success: the live app shows real dates and tasks from those mails, uncertain items wait in the review queue, nothing existing was changed, and the next daily triage skips these mails.

## Users and user stories
- As a parent, I want the existing school mails already in the agenda so that I can use the app today.
- As a parent, I want doubtful items in the review queue, not silently in the agenda.
- As a maintainer, I want the import to be provably add-only and repeatable.

## Scope
1. The agent in this session reads the ~40 mails via the Gmail connector (read-only), applies the triage rules (docs/specs/hc-phase1-triage.md, automation/triage) and writes one triage payload per mail in the existing shape (`messageId, from, subject, sentAt, proposal{summary, group, items}`) to a local file **outside git** (gitignored path, e.g. `.local/mail-import/`).
2. A command (script under scripts/) turns payloads into an add-only SQL file (or calls the same store code against D1). Operator applies it to the live D1 (INSERT only).
3. Tables it may write, only by INSERT: dates, cards, summaries, review_items, processed_mail, run_reports (plus the link tables the same rules write: source_links, summary_links). No UPDATE, DELETE, DROP, ALTER, REPLACE or `INSERT OR REPLACE`; `INSERT OR IGNORE` is allowed.
4. Same validation and rules as the automation API: mailSchema/proposalSchema, resolveWhen (Amsterdam time), link scrubbing, allowlist (fails closed when unset), confidence below the review threshold (0.7) goes to review_items, the 30-mail-per-run limit is applied per batch (40 mails = 2 batches, 2 run reports).
5. Dedup: deterministic ids/keys from the message id and item index, `dedup_key`/`system_key` as triage computes them, and a `processed_mail` row (outcome processed) per mail so the daily run skips them.
6. One run_reports row per batch records the import (automation "triage", status finished, final counts inserted in one go, never updated afterwards).
7. An anonymised fixture (invented names, school, dates; example.* addresses) in the fixtures next to existing triage fixtures, used by tests and by the local demo seed so the dev server shows filled screens.

## Non-goals
Writing to the review queue's decisions, sending invites or mail, scheduling, a UI for import, processing mail without the allowlist, any live migration, touching the 2 existing kids rows, storing real mail text in git, logs, tests or the PR.

## Acceptance criteria
1. Given the fixture payloads, when the command runs, then it writes SQL (or executes against an in-memory D1 in tests) containing only `INSERT` statements; a test scans the emitted SQL and fails on any of UPDATE, DELETE, DROP, ALTER, TRUNCATE, REPLACE (also inside `INSERT OR REPLACE`).
2. Given the same payloads applied twice to the same database, then the second run inserts zero new rows in every table (row counts equal, no error) and exits 0.
3. Given a pre-existing row in each target table, when the import runs, then those rows are byte-identical afterwards.
4. Given a payload that fails mailSchema (bad `sentAt`, unknown kind, more than 40 items, summary under 3 bullets), then nothing from that mail is written and the command reports it by message id; other valid mails still import.
5. Given a sender not on the allowlist, or an unset allowlist, then that mail writes nothing and is reported.
6. Given the same mail through the command and through the existing triage submit on an in-memory store, then the resulting dates, cards, review items and summaries are equal (ids aside), so the rules cannot drift.
7. Given an item with confidence 0.5, then a review_items row exists for it and it is not confirmed in the agenda; an item at 0.9 is inserted per triage rules.
8. Given a mail body or proposal text with a URL, then the stored text has links replaced by "[link verwijderd]".
9. Given the import ran, then each mail has a processed_mail row, and submitting that mail id to the triage endpoint returns `already_processed` with no writes.
10. Given the import ran, then run_reports has a row per batch with automation "triage", counts for dates/cards/review/summaries equal to the rows inserted, and the command never issues an UPDATE to it.
11. Given 40 mails, then they are split into batches of at most 30.
12. Given the repository, then a test fails if a tracked file under fixtures or docs contains an address outside example.* domains or a gitignore entry for the local payload folder is missing; the fixture contains no real names.
13. Given the local dev server (demo seed), when seeded from the fixture, then Overzicht shows dates and tasks, Schoolnieuws shows summaries, and Meer shows at least one review item.
14. Given the import against live D1, then it is run only after a read-only check that the target tables match the expected state, and a before/after row-count line is written to the mission report (counts only, no content).

## UX / behaviour notes
Output of the command is counts per table and per mail id, never mail content. A dry-run flag writes the SQL file only.

## Risks and assumptions
- Riskiest: the agent's reading of the mails (quality of dates). Mitigation: uncertain items go to review; a human reviews the review queue before trusting them.
- Assumption: the importer reuses the triage planning code (pure functions) instead of the store's UPDATE-based counters (bumpCounts uses UPDATE on run_reports), so counts are computed first and inserted once.
- Assumption: the operator applies the SQL to the live D1 (INSERT only is within mission scope; no schema change).
- Assumption: allowlist value comes from the environment/flag, not from the repo.
- Assumption: ids are deterministic (hash of message id + index) so reruns are no-ops.
- Decisions (build, HC-27; answers the test-writer's questions): command is `scripts/mail-import.ts` over the library `src/features/triage/import.ts` (`planImport({payloads, allowlist, kids, groups, now})`). Flags: `--payload`, `--kids-from` (JSON `{kids, groups}` rows or a sqlite file), `--allow` (comma list; bare domains read as `@domain`, falls back to env `SENDER_ALLOWLIST`, unset fails closed), `--out`, `--apply-local <sqlite>`, `--dry-run` (nothing applied), `--now`. Planning runs the real `submitMail` on a scratch in-memory db (migrations 0001-0017, live kids/groups), then dumps rows as `INSERT OR IGNORE`; cards reach their test date by dedup key. Run report status is the triage value (`ok`, or `partial` when mails were invalid); failed message ids are listed in its `errors`. Subdomains of an allowed domain are not allowed (same strict rule as the API). Fixture: `src/features/triage/fixtures/mail-import.fixture.json`; the demo seed (`seedFixtureMail`) loads it re-dated to now. Dedup against live rows relies on an empty target (criterion 14 pre-check); links of a Date that already exists under another id would point at the new id.

## Effort and sequencing
M. Independent of HC-24..26; last so the screens have data. Slices: (1) fixture and planning-to-SQL command with tests; (2) read mails and produce local payloads; (3) apply to live D1 with before/after counts.

## Open questions
None blocking.
