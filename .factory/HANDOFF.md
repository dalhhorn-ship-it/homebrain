# Handoff — 2026-11-30 — HC-28 building; HC-29 draft; delivery test

## State
- main = dab4453 (HC-32 live 2026-11-30: Dan-owned drive-drop card per Social Schools notification; sender check hardened; docs index compacts short specs/decisions/missions/reference). Before: 4d4ed36 (HC-31 Uitjes live 2026-11-30; migration 0021 applied live at Dan's 'Ja'). Before: bc1786f (HC-28 live; migrations 0019+0020 applied live at Dan's 'Ja'). Earlier main 798da0d: D1 null-bind fix (nullSafeDb) + scheduler throttle (Job.minIntervalHours, jobDue; holiday-import 24h) + index trim. Pushed at Dan's "push to main". Fixes + Plan save and holiday import live.
- Work branch claude/dazzling-pasteur-5i1cby: main merged in; HC-28 slice 1 (Schema: src/features/schedule, migration 0019, ADR 0014) and slice 3 (mail links rfc822msgid, migration 0020 source_links.rfc_id, kanban default Alles, Toetsen per kid) merged; tests green. Locked tests updated (74f8c49: hc-phase1b-loui c3; c28 route GET /api/app/loui-week?kid=).
- HC-28 all 3 slices merged, acceptance 198/198, Review: ship (320f019) + review fix; gate only warnings. Ticked. Gap TD-037 (short Wednesday only in week view).
- HC-29 (quick-plan-modal) + HC-30 (HTML digest) built, reviewed (ship after fixes 9d5b4ae), gate PASS at 9797f0e; on work branch (merged with origin/main a59b74e = other session's HC-33 mobile act paths, merge cd3601f). Dan said 'Afwachten': do NOT push to main until the other session finishes HC-33 (67 admitted-red tests on main). Open: forms c9 (exactly one close control) vs quick-plan c2/c3 (Annuleren + ×) — Dan's choice pending (recommended: × only); 2 TS errors in locked tests/acceptance/ipad-kanban-layout/data.ts after merge need a test-writer fix. TD-039. HC-23 (per-calendar kind settings, e.g. toetsen to Family calendar) PRD being drafted, needs Dan's ok.
- Live data adds: first mail batch, Edial voetbal card, test mail (Loui topografie 7 Dec, Engels 16 Dec).

## Open
- Test invite + digest sent to dalhhorn@gmail.com 2026-11-30 (OK). Digest '- - ' bug fixed on branch. 'Uitnodigingen FOUT' in run reports not yet investigated. Delivery config.json still REPLACE_WITH_ calendar ids.
- Live data 2026-11-30: Edial class letter dates (Sinterklaas 4 Dec 13:00, kersttrui + kerstdiner 17 Dec, last school day 18 Dec 12:00, instroomgroep 5 Jan, juffendag 10 Feb, schoolfotograaf 5 Apr; dedup_key manual:*) + card doosjes/inpakpapier due 3 Dec.
- Social Schools: not logging in. Drive folder 'Key docs' (1MXzSheMWOHFJ7Bg1fwfW-zjcs104pQhB) is now drive.folderId for newsletters AND holds uitjes.md (Dan's own weekly Claude task writes it). Standing card manual:socialschools-nieuwsbrief-drive set done after HC-32 went live.
- Dan: Cloudflare Access session duration → 1 month (told).

## Pickup: UX review → HC-32 (branch ccr-f66ed294-lykon3, main merged in)
- docs/reviews/ux-review-2026-11-30.md + parts -a/-b/-c (improvements 1-4, 5-8, 9-11) (+ screenshots/ux-2026-11-30/, 40 shots): independent phone review, no blockers, 8 major, 3 minor. Ran on PRE-HC-28 code (798da0d): re-check findings on current main first.
- docs/specs/mobile-ux-act-paths.md = HC-32 (M6), APPROVED by Dan 2026-11-30 ("Ok bouw"), 8 slices, 66 criteria; the 10 defaults apply; Q7: store nothing on the device (no explicit yes for offline storage).
- Slices 1-3 (criteria 1-24) BUILT on the branch: locked tests tests/acceptance/mobile-ux-act-paths/ 53/53 green, check ok, real-browser check done (screenshots docs/reviews/screenshots/hc-32/). Commits 85dbded, 0472743, 78cf8cd, 710ee4b. New route POST /api/app/plan/undo (no migration). TD-040 (no second reading of tests), TD-041, TD-042. Not on main: needs Dan's "push".
- In progress: reviewer on slices 1-3; test-writer locking slices 4-8 (criteria 25-66). Then developer builds 4 → 8 in order; slice 8 renames "Triage" → "Nieuw", which conflicts with locked ipad-kanban-board c3 (needs an Acceptance-Change update). Commits touching tests/acceptance need trailer `Acceptance-Change: <slug>`.
- Local demo for UI checks: `npm run dev`, then "Demo-account (alleen lokaal)"; in-memory DB reseeds on restart.

## Watch out
- PRD gate: HC-29, HC-30 no code before Dan's ok. Each push to main needs Dan's explicit ok. Live schema changes need Dan's explicit yes.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
