# 0004 — Architecture: one TypeScript Worker + D1, vertical feature folders, offline tests

> Status: accepted · Date: 2026-11-29 · Mission: hc-phase1 · Inputs: GOAL, OPERATING-MODEL, ADR 0002, ADR 0003, specs hc-phase1-*

## Context
Phase 1 needs a few things: a Dutch PWA for two parents, a JSON API, and a narrow automation API for the scheduled Claude run. It also needs cron jobs (digest, publisher, missed-run watch, rollover), a private DB, and adapters for Google (sign-in, Calendar, Gmail send) that must be stand-ins in this mission. Up to 3 developers build in parallel, so slices must not share files. Tests must run offline and fast (≤ 120 s full, ≤ 30 s affected). Node 22.23 and npm are available in the sandbox, and `node:sqlite` works there.

## Options
1. **Default stack confirmed: TypeScript, one Cloudflare Worker (Hono) + D1, static PWA (Preact) from the same Worker's assets; Vitest in plain Node; D1 stood in by `node:sqlite` behind a D1-shaped interface.** Pros: one deployable, free tier, tests offline in ms, and the same SQL runs in test and in production. Cons: `node:sqlite` is experimental (a warning only), and small D1 differences are possible.
2. Same, but Vitest with `@cloudflare/vitest-pool-workers` (workerd/miniflare). Pros: exact runtime fidelity. Cons: a heavier install (workerd binary), slower startup per file, and less sure to work offline in the sandbox.
3. Pages + Functions, or a separate API and front end. Pros: none we need. Cons: two deployables, against "one Worker per deployable".
4. A server-rendered HTML-only UI (no client framework). Pros: no bundle. Cons: the kanban, ticking, 5 s polling and + Plan forms want client state. Rejected.

## Decision
**Option 1.** Runtime deps are `hono`, `preact` and `zod` (input validation at trust boundaries, ADR 0003). Dev deps are `typescript`, `vitest`, `@vitest/coverage-v8`, `esbuild`, `tsx`, `@hono/node-server`, `wrangler` and `@cloudflare/workers-types`. All of them are added once by HC-1. A new dep later is a cross-slice request to the main agent. Lint is `tsc --noEmit` (strict, `noUnusedLocals`). No ESLint: the type check plus the reviewer is proportionate here.

## Components and boundaries
- **Platform** (`src/platform/`): `Db` interface (the D1 subset: `prepare/bind/first/all/run/batch`) with a `node:sqlite` implementation for tests and dev, plus a migration applier. It also holds `Clock` (injectable, Europe/Amsterdam helpers on `Intl`, civil dates as `YYYY-MM-DD`), a safe logger (ids, counts and codes only), and the HTTP app factory with security headers and CSP. It enforces **zone guards by prefix**:
  - `/health` and `/auth/*` are public.
  - `/api/app/*` needs a parent session. The guard is supplied by HC-4 and **denies by default** until then.
  - `/api/automation/v1/*` needs the bearer `AUTOMATION_TOKEN`, compared in constant time, failing closed when unset.
  - `/api/wall/*` needs a wall token. The guard comes from HC-15 and denies by default.

  Features cannot mount routes outside a zone.
- **Feature registry**: each `src/features/<name>/server.ts` exports `feature: Feature = { routes?: {public?, app?, automation?, wall?}, jobs?: Job[], guards?, calendarTargets? }`. Each `src/features/<name>/ui/index.tsx` exports `{ tabsSections?, topTabs?, meerSections?, pages? }`. `tools/gen-features.mjs` writes the gitignored `src/generated/{features.server,features.ui}.ts`. It runs from `vitest.config.ts`, `tools/build.mjs` and `npm run lint`. Result: no shared registration file, and no ownership overlap.
- **Domain core** (`src/core/`, pure TS, HC-3): model types, the de-dup key (kind + normalised title + start date + child), visibility levels, the ownership rule (exactly one of Dan | Partner | Unassigned), group-to-kid resolution, and repositories for dates, cards, summaries, review items, run reports and kids/groups. Feature domain logic sits in `src/features/<f>/domain/*.ts`: Dutch date resolution, triage post-processing, the publish plan, the digest builder, Loui-week and wall selection. These are pure functions with the clock and data passed in.
- **Adapters** are ports with stand-ins, owned by the feature that uses them:
  - auth provider (HC-4)
  - calendar publisher (HC-11)
  - mail sender (HC-13)

  Stand-in sign-in plus `ENVIRONMENT=production` refuses to run (ADR 0003 T15). The parked Google calendar and mail adapters and the `ADAPTERS` switch were removed after HC-20b (TD-023); delivery goes through the outbox (ADR 0007).
- **Worker entry** (`src/worker.ts`): `fetch` handles the Hono app plus the assets binding for the PWA. `scheduled` runs every 15 min (`*/15 * * * *`) and calls each registered job with the clock. Jobs decide on local Amsterdam time and are idempotent: digest Sun 07:00 (DST-safe), publisher with retry, the 36 h watch, and the 1 Aug rollover.
- **UI**: Preact SPA, Dutch, bundled by esbuild into `public/build/` (gitignored). Tokens are copied from the reference `tokens.css`. Layout is by width (phone < 744, tablet 744–1179, laptop ≥ 1180). Tabs are Overzicht · Kalender · Schema · Toetsen · Taken · Schoolnieuws · Things to do · Meer (features add top tabs, ADR 0015), plus "+ Plan"; on a phone one "Menu" button replaces the tab bar. Polling runs every ≤ 5 s while visible. The wall page is a separate small entry (`src/features/wall/ui/page.tsx`) that carries no app code. `tools/build.mjs` bundles `src/ui/main.tsx` plus every `src/features/*/ui/page.tsx`.

## Data model (D1; migrations `migrations/NNNN_*.sql`, number reserved per slice)
`kids`, `groups` (name to kid), `dates` (title, start, end, all_day, kind, kid_id?, visibility cockpit|family|work, dedup_key UNIQUE, confidence, status, attend), `cards` (title, notes, due, owner CHECK in 3 values default Unassigned, status, column, type incl. oefenen/meenemen, test_date_id?, kid_id?), `source_links` (item, source kind mail|import|plan, ref), `summaries`, `review_items` (target, reason, confidence, state), `run_reports` (automation, times, status, counts JSON, errors JSON, tokens). Later slices add `sessions` (0004), `processed_mail` (0006), `plan_drafts` (0010), `calendar_events`/`invites` (0011), `digests_sent` (0013) `wall_tokens` (0015), `deliveries` (0017), `schedule_entries` (0019), `uitjes_brief` (0021), `calendar_settings` (0022) and `wall_ticks` (0025). `dates.notes` came with 0024; 0023 only seeds School hours. Datetimes are stored as UTC ISO strings and all-day dates as civil dates.

## Triage runner contract (Claude run to API, HC-6)
The run lives in `automation/triage/` (PROMPT.md, RUNBOOK.md). It uses Gmail read tools and HTTP to the app host only. Every call carries `Authorization: Bearer $AUTOMATION_TOKEN`:
1. `POST /api/automation/v1/runs {automation:"triage"|"backfill"}` returns `{runId, limit:30}`.
2. `POST …/processed-check {messageIds[]}` returns `{processed[]}`. `GET …/drafts` returns the + Plan drafts.
3. Per mail: `POST …/runs/:runId/mails {messageId, from, subject, sentAt, proposal}`. The proposal is `{summary: string[3..5], items: [{type: date|test|card|bring|change, title, when: {day?, month?, year?, weekday?, relative?: tomorrow|this_week|next_week, time?, endDay?}, group?, kind?, attend?, confidence, change?: {action: moved|cancelled, newWhen?}}]}`. The API returns `{outcome, created, dropped, review}`. Attachments of the backfill message use `messageId = parentId#n` with their own `sentAt`. When the run is past its limit, the API answers `409` and the run counts the mail as left over.
4. `POST …/runs/:runId/errors {messageId, code}` and `POST …/runs/:runId/finish {tokensIn, tokensOut, leftOver}`.

Claude does the classification and reading. The **domain core** is deterministic and unit-tested. It does:
- zod validation and limits (ADR 0003 T2)
- the sender allowlist (`SENDER_ALLOWLIST`)
- resolving `when` against `sentAt`, with an ambiguous year going to review
- the past-date drop against the processing clock
- group to kid, where an unknown group goes to review
- confidence below 0.7 going to review
- de-dup and per-`messageId` idempotency
- a test producing a test Date (cockpit) plus up to three practise Cards (10, 5 and 1 day before, squeezed when the test is near; HC-36, `src/core/practice.ts`)
- moved or cancelled producing a linked review item
- the "Wat we ermee deden" line built from actual counts

Acceptance tests replay recorded proposals (`*.proposal.json` beside each anonymised mail fixture). Model quality is checked by a separate eval, not by the unit suite.

## Test strategy
- **Unit** (co-located `src/**/*.test.ts`, Node env): all domain functions (TDD), repositories against in-memory `node:sqlite` with the real migrations (fresh DB per test, ~ms), routes via `app.request()` with stand-ins and a fixed clock, zone guards, and repo hygiene. UI logic sits in pure `*.model.ts` files; components are not unit-tested.
- **Acceptance** (`tests/acceptance/`, locked, test-writer): uses `createTestApp()` from `src/platform/testing.ts`, which returns `{request, db, clock, standins: {auth, calendar, outbox}}`. It runs through `acceptance.command`, never as part of `commands.test`.
- **UI at three widths**: `ui-comprehensive-tester` against `npm run dev` (Node server via `@hono/node-server`, `node:sqlite`, stand-ins, seeded anonymised data). No workerd is needed.
- **Budget**: no network, no workerd, no browser in the unit suite. The target is < 20 s full and < 5 s affected.

## Commands (factory.json)
| key | command |
|---|---|
| test | `npx vitest run --reporter=dot` (config `include: ["src/**/*.test.{ts,tsx}"]`, `exclude: ["tests/acceptance/**"]`) |
| test_affected | `npx vitest run --changed --reporter=dot` |
| coverage | `npx vitest run --coverage --reporter=dot` (v8, `json-summary` into `coverage/coverage-summary.json`, thresholds 80 % on `src/core/**` and `src/features/*/domain/**`) → `coverage_report: {format: "istanbul", file: "coverage/coverage-summary.json"}` |
| lint | `npm run lint` (gen-features, then `tsc --noEmit`) |
| build | `npm run build` (`node tools/build.mjs`: gen-features + esbuild UI bundles; wrangler bundles the Worker at deploy) |
| acceptance.command | `npx vitest run --config vitest.acceptance.config.ts --reporter=dot` |
| deploy | empty (git route A; wrangler `build.command = "npm run build"`) |

CI (`.github/workflows/ci.yml`) adds `actions/setup-node` (22) and `npm ci` before the gate.

## Folder layout
`src/{worker.ts, env.ts, platform/, core/, features/<name>/{server.ts, domain/, store.ts, ui/}, ui/, dev/, generated/ (ignored)}` · `migrations/` · `data/holidays/` · `automation/{triage,backfill}/` · `tools/` · `public/` · `tests/acceptance/` (fixtures inside) · `wrangler.jsonc`

## Secrets and bindings (all declared in `src/env.ts` by HC-1)
`DB` (D1), `ASSETS`, `ENVIRONMENT`, `ADAPTERS`, `AUTH_PROVIDER`, `PARENTS` (JSON `[{email, owner}]`), `SENDER_ALLOWLIST`, `AUTOMATION_TOKEN`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_ASSISTANT_REFRESH_TOKEN`, `WORK_EMAIL_DAN`, `APP_URL`, `OFFICE_HOURS` (default `08:30-17:30`).

## Risks and spikes
- Spike (HC-1, 30 min): run the `node:sqlite` D1 shim through `batch`, `RETURNING`, `meta.changes` and the migrations. If it fails, fall back to Option 2 for the store tests only.
- Parked: Cloudflare account, D1 database and preview URL. Also the real Google OIDC, Calendar and Gmail-send adapters, the tool allowlist of the Claude run, and checking the holiday file against rijksoverheid.nl if it cannot be reached.

## Assumptions
Hono is acceptable as the router. One Worker serves the app, the API and the assets. All slices land on `mission/hc-phase1` in wave order. Shared docs (BACKLOG, TECH-DEBT, CHANGELOG, INDEX) are updated by the main agent at landing, not by slices.

## Build order (slices; Owns are non-overlapping; test-writer owns `tests/acceptance/**` separately)
| Slice | Owns | Wave | Depends on |
|---|---|---|---|
| HC-1 Skeleton, registry, zones, test harness, CI, commands | `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `vitest.acceptance.config.ts`, `wrangler.jsonc`, `.gitignore`, `tools/`, `src/worker.ts`, `src/env.ts`, `src/platform/`, `src/dev/`, `.github/workflows/ci.yml`, `factory.json`, `docs/OPERATING-MODEL.md` | 1 | - |
| HC-3 Data foundation, de-dup, visibility, groups, rollover | `src/core/`, `src/features/rollover/`, `migrations/0001_*.sql` | 2 | HC-1 |
| HC-4 Google sign-in (stand-in), allowlist, sessions | `src/features/auth/`, `migrations/0004_*.sql` | 2 | HC-1 |
| HC-5 Holiday and school-year import | `src/features/holidays/`, `data/holidays/`, `migrations/0005_*.sql` | 3 | HC-3 |
| HC-6 Daily triage API + domain + prompt | `src/features/triage/`, `automation/triage/`, `migrations/0006_*.sql` | 3 | HC-3, HC-4 |
| HC-9 App shell, five tabs, views API, PWA | `src/ui/`, `public/`, `src/features/views/`, `migrations/0009_*.sql` | 3 | HC-3, HC-4 |
| HC-7 Batch backfill (.eml attachments) | `src/features/backfill/`, `automation/backfill/`, `migrations/0007_*.sql` | 4 | HC-6 |
| HC-8 Review queue | `src/features/review/`, `migrations/0008_*.sql` | 4 | HC-6, HC-9 |
| HC-8b Run reports, Automatisering, 36 h watch | `src/features/runs/` | 4 | HC-6, HC-9 |
| HC-10 + Plan and drafts | `src/features/plan/`, `migrations/0010_*.sql` | 5 | HC-9, HC-6 |
| HC-11 Publisher: Family master + personal invites, budget | `src/features/invites/`, `migrations/0011_*.sql` | 5 | HC-8 |
| HC-13 Sunday digest | `src/features/digest/`, `migrations/0013_*.sql` | 5 | HC-9, HC-8b |
| HC-12 Work-calendar targets (neutral, free/busy, office hours) | `src/features/work-invites/`, `migrations/0012_*.sql` | 6 | HC-11 |
| HC-14 Loui's printable week | `src/features/loui-week/`, `migrations/0014_*.sql` | 6 | HC-9 |
| HC-15 Wall mode + link tokens | `src/features/wall/`, `migrations/0015_*.sql` | 6 | HC-9 |

| Cross-cutting: release, audit, deploy checklist (HC-16, HC-20b) | `docs/DEPLOY-CHECKLIST.md`, `docs/decisions/`, `docs/BACKLOG.md`, `docs/TECH-DEBT.md`, `docs/CHANGELOG.md`, `docs/INDEX.md`, `docs/missions/` | after the last wave | all |
| Cross-cutting: acceptance admission (`acceptance.py admit`) | `tests/acceptance/manifest.json`, `metrics/acceptance-baseline.json` (written by tooling, never by a slice) | after the owning slice | the slice under test |

The two cross-cutting rows have no slice: `slices.py land` refuses them on ownership, so the main agent lands them by hand after `gate.py` passes (HC-16 audit and deploy checklist are main-agent and security work).

## Consequences
Easier: slices are self-contained folders, the whole suite runs offline in seconds, and there is one deploy. Harder: the registry generator is a small piece of build magic (documented in `tools/`), and fidelity with real D1 and Google needs a check on the first real deploy (HC-16 checklist). Measure: suite time against budget, domain coverage ≥ 80 %, and zero ownership violations from `scripts/slices.py check`.
