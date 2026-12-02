# 0021 — Triage reads attachments in the run; SQL guard as a unit test

> Status: accepted · Date: 2026-12-02 · Inputs: docs/specs/triage-attachments.md (HC-56, incl. revision 2026-12-02), ADR 0003 (T1, T2, T12, T13), ADR 0007 (T14', T21) · Design: docs/design/triage-attachments/architecture.md

## Context
Triage must read PDF, image and .docx attachments of allowlisted mail without external services, without storing files, and without weakening T1 (injection) or T12 (no bodies stored). The revision also asks for a build-failing check that every SQL statement in `src/` binds its values. Today all runtime SQL uses `?` binds. A few statements interpolate constant fragments: column lists in `core/store.ts`, `?`-mark lists in `delivery/domain/outbox.ts`, `runs/details.ts` and `triage/store.ts`, and `AUDIT_LIMIT` in `settings/server.ts`. One offline module, `triage/import.ts`, builds SQL text from mail-derived values through `lit()` (`'` doubled). Four thin helpers pass a `sql: string` parameter on to `prepare` (`core/store.ts` one/many, `plan.ts` del, `runs/details.ts` all, `platform/feature.ts` recent), so a check that looks only at `prepare(` misses their callers.

## Options
**A. Where attachments are read**
1. The model reads them in the cloud run. Bytes go into a scratch dir. Images and PDFs are opened with the session's file reader (native vision and PDF). A .docx goes through a node-built-ins helper that unzips `word/document.xml` and prints plain text. Pros: no new service, no npm dependency, and nothing reaches the app. Cons: it depends on the connector's download format (see the spike), and tokens grow with the images.
2. Send the bytes to the Worker and parse or OCR them there. Cons: bytes cross B2 and get stored or logged (T12), the Worker needs a PDF or OCR library, and the Worker gains an upload attack surface. Rejected.
3. External OCR or conversion API. Excluded by the PRD (non-goal). Rejected.

**B. Where limits are enforced**
1. Prompt only. Cheap, but the model enforces it unreliably.
2. Layered (chosen). The prompt checks the metadata size before download (AC4, AC8) and the counts per mail and per run (5 and 20). A deterministic helper `automation/triage/attachment.mjs` checks each file: the size from the decoded bytes, the type from magic bytes (not the name or MIME), PDF encryption and page count, .doc and .docm refusal, and zip limits. The app schema is the backstop: at most 5 attachments counted per mail, filename 80 chars, the existing text caps.

**C. Carrying the source and the report**
1. Add a new `source_links` kind or a new column. Needs a migration, and `ref` must stay the message id (idempotency and run-detail joins). Rejected.
2. Add an optional item field `attachment` (sanitised filename, max 80, no control chars) and an optional `printed: true`. The app caps an attachment item's confidence at 0.69 unless `printed`. The review item created for it stores `{source: "bijlage: <name>"}` in `review_items.payload` (migration 0030 exists). Attachment counts go to a mail-level `attachments: {read, skipped: {<code>: n}}` field that `bumpCounts` adds to `run_reports.counts`. No migration (chosen).

**D. SQL injection guard**
1. A lint plugin or the TypeScript compiler API. typescript ^7 (native port) has no stable JS AST API, and an ESLint plugin is a new dependency. Rejected.
2. Grep `prepare(` in check.sh. This misses the helper callers and multi-line templates. Rejected.
3. A vitest self-test `src/platform/sql-guard.test.ts` with a small string, comment and template scanner (chosen).

## Decision
A1, B2, C2, D3. The guard rules:
- **R1:** the first argument of every `prepare(` and `.exec(` in non-test `src/**/*.{ts,tsx}` must be one of these:
  - a string literal
  - a template literal
  - the identifier `sql` inside one of the listed helpers. The list (`SQL_HELPERS`) holds the four helpers above, plus `platform/db.ts`, `platform/node-sqlite.ts` and `platform/migrate.ts`, which runs migration files.
- **R2:** any template literal whose static text contains an uppercase SQL keyword (`SELECT|INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER|PRAGMA` together with `FROM|INTO|SET|WHERE|TABLE`) and has `${…}` must use only interpolations listed in `SQL_SAFE_INTERPOLATIONS`. Each entry is `{file, expr, why}` with whitespace-normalised exact text. Rule R2 covers helper callers wherever they are. An entry that no longer matches fails, so the list cannot rot.
- **R3:** an SQL-keyword string literal joined with `+` fails. There is no allowlist for R3.
- **Seed list:** the constant column and mark fragments above. In `import.ts` the only allowed value interpolation is `lit(...)`, the one documented exception: an offline emitter run once by the owner with reviewed output.
- **Where it runs:** in the unit suite (`metrics.py test`, CI). `scripts/check.sh` also runs it as a single file (about 1 s). Reason: `vitest --changed` (test_affected) never selects it, because it imports nothing from `src/`.
- **Revision acceptance:** text from attachments reaches the store only through the same zod caps. Two tests cover the SQL payload. One submits a proposal titled `'); DROP TABLE dates; --` and expects it stored verbatim with all tables intact. The other runs the `import.ts` round trip: emit, execute on a scratch db, tables intact.

## Consequences
- New tool allowlist entries for the triage run (`config.json`): the Gmail attachment download tool (name from the spike), the file reader for images and PDFs, and `Bash(npx tsx automation/triage/attachment.mjs:*)`. There is still no write or send tool. Bytes are saved under random names in the run's scratch dir, never under the attachment's name, and the helper deletes them at the end (`clean`).
- HEIC is `unsupported_type` unless the file reader opens it (no converter dependency).
- Filenames are not stored in D1 except as the review source label. The per-attachment lines (filename and code) appear only in the run's own end-of-run summary. That meets AC4 without breaking AC12 and T12.
- New SQL with a non-constant fragment fails the build until someone adds an allowlist entry with a reason. That is deliberate friction for review.
- **ADR 0003 amendment points** (done in the slice that ships the prompt change):
  - T1: attachments, image text included, are data. The eval fixtures are named in the test column.
  - New T23: injection through image, PDF or docx content. Residual risk: vision text cannot be filtered before the model sees it. Mitigation: no outbound tools, review cap 0.69, eval gate before go-live.
  - New T24: hostile files (zip bomb, encrypted, macro, oversized). Mitigation: the helper's limits, no execution, and embedded objects ignored.
  - New T25: SQL injection through any mail, attachment or settings text. Mitigation: bound parameters and the SQL guard.
  - T12: the scratch files and the counts-only report.
  - T13: fixtures generated from reviewed source text.
  - T16: the 20-attachment run cap.
  - B1 text: attachments are now opened, inside the run only.
- Measure in the first week: attachment items reviewed against approved, the run's token use against the cap, and skip codes per run.
