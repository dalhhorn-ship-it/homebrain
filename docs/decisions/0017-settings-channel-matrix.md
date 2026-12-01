# 0017 — Settings channel matrix: what goes where

> Status: accepted · Date: 2026-11-30 · Extends HC-23 (docs/specs/calendar-kind-settings.md) · PRD docs/specs/settings-channel-toggles.md (HC-38)

## Context
One family-wide switch per row (7 date kinds, Schema, taak, oefenen, meenemen) per channel (Agenda + uitnodiging, Wandscherm, Weekmail), with no visible change at install. Today only Agenda can be configured (`calendar_settings`, migrations/0022, read by `familyTarget` src/features/invites/domain/targets.ts:50). Wall/print/Saturday mail filter in code (`buildMyWeek` src/features/my-week/domain/my-week.ts:63,67-69,79) and so does the digest (src/features/digest/domain/digest.ts:187,197). Settled: the Saturday mail follows Weekmail, switching off leaves sent invites in place, the dan/partner rows are hidden but kept.

## Options
1. **Reuse `calendar_settings` with new `calendar` values `wall`, `weekmail` and new `kind` values `schedule`, `taak`, `oefenen`, `meenemen`.** No schema change and no backfill. An absent row means the default. The old reader ignores unknown values (`parseCalendar`/`parseKind`, invites/domain/settings.ts:24), so old and new code both run on the same data. Con: the column is named `calendar` but now holds a channel (documented here).
2. **New `channel_settings(channel,row,enabled)` table.** Clean names. Con: the HC-23 family rows must be copied over (a backfill), and the two tables must not drift during the deploy.
3. **New columns `wall`, `weekmail` on `calendar_settings`.** Con: Schema and card rows would get a meaningless Agenda value, and existing rows need defaults per kind (a backfill).

## Decision
**Storage:** option 1. Channel `agenda` maps to `calendar='family'`, `wandscherm` to `'wall'`, `weekmail` to `'weekmail'`. The dan/partner rows stay untouched and unread. The only migration is **0026_settings_audit.sql** (next free number; check again at build time): `CREATE TABLE settings_audit (id TEXT PRIMARY KEY, at TEXT NOT NULL, by TEXT NOT NULL, action TEXT NOT NULL /* set|restore */, row TEXT, channel TEXT, old INTEGER, new INTEGER)`. It is additive and we keep every row (a few per year; no pruning). Order: migration first (old code ignores the table), then deploy slice 1. Applying it live needs the user's explicit yes.

**Shared predicate** in `src/core/channels.ts` (pure, plus one loader; features import only core): `CHANNELS`, `ROWS` (PRD display order: study_day, holiday, birthday, event, test, deadline, other, schedule, taak, oefenen, meenemen), `applicable(ch,row)` (Agenda only for date kinds), `DEFAULTS`, `channelAllows(s, ch, row) = applicable && s[ch][row]`, `loadChannelSettings(db)`. A switch is a kind gate only. Each consumer keeps its status, visibility, kid and attend rules.

**Consumers:**
- Planner (`targets.ts:50-51`): `enabled = DATE_KINDS.filter(k => channelAllows(s,"agenda",k))`. The already-sent rule (targets.ts:53-55) is unchanged. Work targets (targets.ts:93,112) never read settings.
- `buildMyWeek` gets an optional `allow(row)`, defaulting to the Wandscherm defaults. It gates the day notes (:63, holiday/study_day), schedule blocks (:65, `schedule`), dated blocks (:69) and tasks (:79, `c.type`). `holidaySpans(dates)` (:62) stays ungated, so hiding the Vakantie note never brings school blocks back. When birthday/deadline/other are on, they show for the own kid or for no kid, with new tags `Verjaardag`/`Deadline`/`Overig`. Birthday, deadline and other additionally require `visibility = family`, as events do, so a parent-only (cockpit) item never reaches the bearer-token wall, print or Saturday mail. Tests stay own-kid only. Events stay attended-only. `weekFor` (my-week/load.ts:32) passes `allow` through.
- The wall and the print pass Wandscherm. The **Saturday mail passes Wandscherm AND Weekmail** (my-week/server.ts:63): it is the printed wall week, and Weekmail can hide things from it but cannot add what the wall hides.
- Digest: `DigestInput.allow?` (default: allow all) filters `open` cards by `c.type` (:187) and week dates by `d.kind` (:197). The Toetsen section follows from it. The empty-week rule is unchanged. News, review and runs are not gated.
- PAUSED is checked before any settings read (invites/server.ts:28, digest/server.ts:27, my-week/server.ts:41), so kill switches still win.

**Default matrix (today's behaviour, read from code):**

| Row | Agenda (confirmed, family/work vis.) | Wandscherm (wall, print) | Weekmail: digest | Weekmail: Saturday mail |
|---|---|---|---|---|
| Studiedagen, Vakanties | on | on (day note, incl. proposed) | on (non-rejected) | via wall: on |
| Verjaardagen | on | **off** (never shown) | on | via wall: off |
| Afspraken | on | on (attended only, own/no kid) | on (all) | via wall: attended only |
| Toetsen | off | on (own kid, confirmed) | on | via wall: on |
| Deadlines, Overig | off | off | on | via wall: off |
| Schema | n/a | on | on (digest has no schedule) | on |
| Taken, Oefenen, Meenemen | n/a | on | on (all open cards) | on |

Stored defaults: Agenda = HC-23 seed. Wandscherm: birthday, deadline and other off, everything else on. Weekmail: all on. "On" means the consumer's current rule, so two cells are not a plain on/off: Afspraken on the wall means attended events only, and Weekmail "on" for Verjaardagen/Deadlines/Overig reaches only the digest.

**API** (new `src/features/settings/server.ts`, behind the existing session middleware: 401 when signed out; either parent may edit): `GET /settings/channels` returns `{ channels:[{id,label}], rows:[{id,label,group:"date"|"schedule"|"card", cells:{[ch]:{applicable,value,default}}}], audit:[last 20 {at,by,action,row,channel,old,new}] }`. `PUT /settings/channels {row,channel,enabled:boolean}` returns 400 for an unknown row or channel, a non-applicable cell or a non-boolean value, and stores nothing in that case. It upserts the row and one audit entry in one `db.batch` and returns the matrix. `POST /settings/channels/restore` deletes the `family`/`wall`/`weekmail` rows (absent means default) and writes one `restore` audit entry. The HC-23 `/settings/calendars` routes, `mayEdit` and the More.tsx `AgendaSettings` are removed in slice 2.

**UI:** `src/ui/channel-matrix.tsx` replaces `AgendaSettings` in Meer > Instellingen (More.tsx:61, core UI as today), titled "Wat gaat waarheen". A new `Switch` in src/ui/components.tsx: `<button role="switch" aria-checked aria-label="<rij> in <kanaal>">` with a minimum size of 44 px (a native button toggles on Space and Enter). It is one DOM tree, a CSS grid matrix that becomes one card per row on phones, so switches are never duplicated. Not-applicable cells show a dash and are not focusable. A toggle saves optimistically and reverts with a toast on failure. "Standaard herstellen" asks for confirmation first.

## Consequences
No backfill. Only an additive table goes live. The predicate is unit-tested over all 33 cells. Regression fixtures with every kind prove the planner, wall, print and both mails are byte-identical under the defaults (AC1). Slices: (1) core/channels, settings routes, audit and migration 0026, Agenda port (needs the live migration); (2) matrix UI and removal of HC-23 (after 1); (4) Wandscherm in buildMyWeek (after 1 and HC-37); (3) Weekmail in the digest and the Saturday mail (after 1 and 4). Risks: HC-37 code is still moving (my-week.ts); the audit is shown on the settings screen, not in run_reports, which would leak into the digest's Automatiseringen lines.

## Addendum (HC-51, 2026-12-01): Kanban channel
A fourth channel `kanban` (stored as `calendar_settings.calendar = 'kanban'`, label "Kanban", after Weekmail) decides which Taken cards the system itself creates from mail. It is applicable only to the card rows Taken, Oefenen and Meenemen (the mirror of Agenda, which is date-only); date rows and Schema show a dash and PUT answers 400. Default on, absent row = on, no migration. Gates: mail triage (`card` item, `bring` item, the three practice cards of a test) and the manual practice top-up (Oefenen). Not gated: + Plan, cards made by hand, the rollover reminder, the Drive-drop task. A skipped item is counted as `skippedBySetting` (mail result with `skippedNote`, run counts, finish body, Automatisering view) with the text "N overgeslagen door instelling". `restore` also deletes the `kanban` rows. Existing cards stay; no backfill on switch-on. The predicate now covers 44 cells.
