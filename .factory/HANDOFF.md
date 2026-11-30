# Handoff — 2026-11-30 — HC-28 building; HC-29 draft; delivery test

## State
- main = 4d4ed36 (HC-31 Uitjes live 2026-11-30; migration 0021 applied live at Dan's 'Ja'). Before: bc1786f (HC-28 live; migrations 0019+0020 applied live at Dan's 'Ja'). Earlier main 798da0d: D1 null-bind fix (nullSafeDb) + scheduler throttle (Job.minIntervalHours, jobDue; holiday-import 24h) + index trim. Pushed at Dan's "push to main". Fixes + Plan save and holiday import live.
- Work branch claude/dazzling-pasteur-5i1cby: main merged in; HC-28 slice 1 (Schema: src/features/schedule, migration 0019, ADR 0014) and slice 3 (mail links rfc822msgid, migration 0020 source_links.rfc_id, kanban default Alles, Toetsen per kid) merged; tests green. Locked tests updated (74f8c49: hc-phase1b-loui c3; c28 route GET /api/app/loui-week?kid=).
- HC-28 all 3 slices merged, acceptance 198/198, Review: ship (320f019) + review fix; gate only warnings. Ticked. Gap TD-037 (short Wednesday only in week view).
- HC-29 Quick-Plan modal PRD DRAFT docs/specs/quick-plan-modal.md: needs Dan's ok; 3 open questions (drop "Bewaar als concept" button keep tab; "half 3"=14:30 for 1-6; parse per keystroke).
- Live data adds: first mail batch, Edial voetbal card, test mail (Loui topografie 7 Dec, Engels 16 Dec).

## Open
- Test invite + digest sent to dalhhorn@gmail.com 2026-11-30 (OK). Digest '- - ' bug fixed on branch. HC-29 (Quick-Plan) and HC-30 (HTML digest) draft PRDs await Dan's ok. 'Uitnodigingen FOUT' in run reports not yet investigated. Delivery config.json still REPLACE_WITH_ calendar ids.
- Live data 2026-11-30: Edial class letter dates (Sinterklaas 4 Dec 13:00, kersttrui + kerstdiner 17 Dec, last school day 18 Dec 12:00, instroomgroep 5 Jan, juffendag 10 Feb, schoolfotograaf 5 Apr; dedup_key manual:*) + card doosjes/inpakpapier due 3 Dec.
- Social Schools: not logging in. Drive folder 'Key docs' (1MXzSheMWOHFJ7Bg1fwfW-zjcs104pQhB) is now drive.folderId for newsletters AND holds uitjes.md (Dan's own weekly Claude task writes it). Card for Dan to drop newsletters there (system_key manual:socialschools-nieuwsbrief-drive). Offered: auto-card per Social Schools notification (needs Dan's 'ja, automatisch' + PRD).
- Dan: Cloudflare Access session duration → 1 month (told).

## HC-33 phone act paths (was HC-32 in commits/TDs; PRD docs/specs/mobile-ux-act-paths.md, approved "Ok bouw" 2026-11-30)
- main = a59b74e: slices 1-3 + review fixes, pushed at Dan's "Push to main" 2026-11-30. Live not confirmed: factory.json has no production_url, deploy-watcher could not check; GitHub `gate` was still running.
- Branch ccr-f66ed294-lykon3 (pushed): ALL 8 slices built + review fixes (slices 4-6: 0bb356d b5fd314 fadfb75; 7-8: b45c265 8ce549b c7dae86; review follow-ups e33a58c; gate lint/secret fixes b21c251 4af87ef). Acceptance 340/340, check ok, lint clean, no migration. Slices 4-8 NOT on main.
- main's GitHub `gate` is RED on a59b74e (lint + secret-in-diff, both fixed on the branch; `review-missing`). Cloudflare builds succeeded, so slices 1-3 are live. Lesson: run the FULL `python3 scripts/gate.py --no-record` before any push to main, not `--only`.
- Next: final reviewer over d2c923b, b45c265..c7dae86, e33a58c → `Review: ship` trailer (policy docs/policies/merge-gate.md) → full gate green → `acceptance.py baseline` → ask Dan for "push" (slices 4-8) → karen/jenny, tick HC-33. Dan to check on his phone: sign-in behind Cloudflare Access when offline/expired (TD-044a), iOS zoom, keyboard over sheets.
- Second reading of the locked tests never ran (TD-040). Sub-agents sometimes rewrite coordinator WIP commits: after each agent, `git fetch` and merge, never force-push.
- Local demo: `npm run dev`, then "Demo-account (alleen lokaal)"; in-memory DB reseeds on restart.

## Watch out
- PRD gate: HC-29, HC-30 no code before Dan's ok. Each push to main needs Dan's explicit ok. Live schema changes need Dan's explicit yes.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
