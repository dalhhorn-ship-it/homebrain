# Handoff — 2026-11-30 — HC-28 building; HC-29 draft; delivery test

## State
- main = 58465f4 (2026-11-30): squash of HC-29 Quick-Plan modal, HC-30 HTML digest, HC-23 calendar kind settings, on top of HC-33 (babf11e). Migration 0022 applied live first at Dan's 'Ja'. Gate PASS on the squash. Earlier live: HC-32 dab4453, HC-31 4d4ed36 (0021), HC-28 bc1786f (0019, 0020), D1 null-bind fix 798da0d.
- Work branch claude/dazzling-pasteur-5i1cby has main merged back (7ae5ce7).
- HC-23: personal (dan/partner) rows stored but not yet used: needs personal delivery targets (calendarKey) + delivery config. TD-037, TD-039.
- Offered Dan: a test digest in the new HTML design to dalhhorn@gmail.com.

## Open
- Test invite + digest sent to dalhhorn@gmail.com 2026-11-30 (OK). Digest '- - ' bug fixed on branch. 'Uitnodigingen FOUT' in run reports not yet investigated. Delivery config.json still REPLACE_WITH_ calendar ids.
- Live data 2026-11-30: Edial class letter dates (Sinterklaas 4 Dec 13:00, kersttrui + kerstdiner 17 Dec, last school day 18 Dec 12:00, instroomgroep 5 Jan, juffendag 10 Feb, schoolfotograaf 5 Apr; dedup_key manual:*) + card doosjes/inpakpapier due 3 Dec.
- Social Schools: not logging in. Drive folder 'Key docs' (1MXzSheMWOHFJ7Bg1fwfW-zjcs104pQhB) is now drive.folderId for newsletters AND holds uitjes.md (Dan's own weekly Claude task writes it). Standing card manual:socialschools-nieuwsbrief-drive set done after HC-32 went live.
- Dan: Cloudflare Access session duration → 1 month (told).

## HC-33 phone act paths (was HC-32 in commits/TDs; PRD docs/specs/mobile-ux-act-paths.md, approved "Ok bouw" 2026-11-30)
- main = a59b74e: slices 1-3 + review fixes, pushed at Dan's "Push to main" 2026-11-30. Live not confirmed: factory.json has no production_url, deploy-watcher could not check; GitHub `gate` was still running.
- main = babf11e: ALL 8 slices live (Cloudflare builds + GitHub gate green), pushed at Dan's "Push to main" 2026-11-30. HC-33 NOT ticked: jenny audit found 58/66 criteria fully met.
- Branch ccr-f66ed294-lykon3 (pushed), ahead of main: audit follow-ups 6bafb3d + b438696 (Voorstel chip only a button when a review item exists; Kalender month fits at 360; holiday ☰ marker + aria-label; TD-045 a-c), reviewed `Review: ship` 6e49903. Waiting for Dan's "push". Always run the FULL `python3 scripts/gate.py --no-record` before pushing main.
- Amendment A1 (Loui wall shows all his confirmed tests + linked practise cards, any visibility except work; hint in Meer → Wandscherm; threat model T8 updated) approved by Dan 2026-11-30, built (08e82ce), reviewed `Review: ship` fd645b4, on the branch, NOT on main. TD-048: make the filter an allowlist.
- Waiting for Dan's "push" (audit follow-ups + A1). Then tick HC-33. Still open for Dan: TD-046 (confident mail dates stay "proposed", cannot be confirmed; until solved A1 only helps tests from + Plan/Controleren) — advised its own small PRD by product-manager.
- Dan to check on his phone: login after Access session expiry, iOS zoom, keyboard over + Plan.
- Second reading of the locked tests never ran (TD-040). Sub-agents sometimes rewrite coordinator WIP commits: after each agent, `git fetch` and merge, never force-push.
- Local demo: `npm run dev`, then "Demo-account (alleen lokaal)"; in-memory DB reseeds on restart.

## Watch out
- PRD gate: HC-29, HC-30 no code before Dan's ok. Each push to main needs Dan's explicit ok. Live schema changes need Dan's explicit yes.
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
