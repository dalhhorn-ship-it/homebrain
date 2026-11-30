# Handoff — 2026-11-30 — HC-28 building; HC-29 draft; delivery test

## State
- main = bc1786f (HC-28 live; migrations 0019+0020 applied live at Dan's 'Ja'). Earlier main 798da0d: D1 null-bind fix (nullSafeDb) + scheduler throttle (Job.minIntervalHours, jobDue; holiday-import 24h) + index trim. Pushed at Dan's "push to main". Fixes + Plan save and holiday import live.
- Work branch claude/dazzling-pasteur-5i1cby: main merged in; HC-28 slice 1 (Schema: src/features/schedule, migration 0019, ADR 0014) and slice 3 (mail links rfc822msgid, migration 0020 source_links.rfc_id, kanban default Alles, Toetsen per kid) merged; tests green. Locked tests updated (74f8c49: hc-phase1b-loui c3; c28 route GET /api/app/loui-week?kid=).
- HC-28 all 3 slices merged, acceptance 198/198, Review: ship (320f019) + review fix; gate only warnings. Ticked. Gap TD-037 (short Wednesday only in week view).
- HC-29 Quick-Plan modal PRD DRAFT docs/specs/quick-plan-modal.md: needs Dan's ok; 3 open questions (drop "Bewaar als concept" button keep tab; "half 3"=14:30 for 1-6; parse per keystroke).
- Live data adds: first mail batch, Edial voetbal card, test mail (Loui topografie 7 Dec, Engels 16 Dec).

## Open
- Test invite + digest sent to dalhhorn@gmail.com 2026-11-30 (OK). Digest '- - ' bug fixed on branch. HC-30 draft PRD docs/specs/digest-email-design.md (HTML mail on shared tokens) awaits Dan's ok. 'Uitnodigingen FOUT' in run reports not yet investigated. Delivery config.json still REPLACE_WITH_ calendar ids.
- Live data 2026-11-30: Edial class letter dates (Sinterklaas 4 Dec 13:00, kersttrui + kerstdiner 17 Dec, last school day 18 Dec 12:00, instroomgroep 5 Jan, juffendag 10 Feb, schoolfotograaf 5 Apr; dedup_key manual:*) + card doosjes/inpakpapier due 3 Dec.
- Social Schools newsletters: advised NOT to log in (credentials/ToS); proposed Drive 'Parent OS input' folder (HC-20c, automation/triage/config.json drive.folderId placeholder). Waiting for Dan's folder link.
- Dan: Cloudflare Access session duration → 1 month (told).

## Pickup: UX review → HC-32 (branch ccr-f66ed294-lykon3, main merged in)
- docs/reviews/ux-review-2026-11-30.md + parts -a/-b/-c (improvements 1-4, 5-8, 9-11) (+ screenshots/ux-2026-11-30/, 40 shots): independent phone review, no blockers, 8 major, 3 minor. Ran on PRE-HC-28 code (798da0d): re-check findings on current main first.
- docs/specs/mobile-ux-act-paths.md = HC-32 (M6), DRAFT, 8 slices, 66 criteria, covers review items 1-11. Shown to Dan; he said "Ok zet de documentatie neer" = park for another thread, NOT a build approval. Needs his explicit "ok bouw" + the 10 default answers (Q7 offline storage of kids' data: explicit yes needed, default store nothing).
- Next steps: (1) product-manager re-validates HC-32 against current main and dedupes slice 2 with HC-29 quick-plan-modal; (2) show Dan, get ok; (3) test-writer locks tests per slice; (4) build slices 1-3 first (target 19 Dec).
- Local demo for UI checks: `npm run dev`, then "Demo-account (alleen lokaal)"; in-memory DB reseeds on restart.

## Watch out
- PRD gate: HC-29, HC-30, HC-32 no code before Dan's ok. Each push to main needs Dan's explicit ok. Live schema changes need Dan's explicit yes.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
