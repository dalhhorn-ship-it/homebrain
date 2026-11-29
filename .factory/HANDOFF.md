# Handoff — 2026-11-29 ~16:00 — mission hc20 STOPPED by Dan ("ok pause here, will pick up fresh"); wave 1 built, parked as patches (branch mission/hc20 → pushed to origin claude/confident-maxwell-mcc7n6)

## Task
Dan (PM, plain words, one recommendation) builds Parent OS in homebrain. HC-20 = delivery through Claude connectors (outbox executed by the daily Claude run via the assistant account's Calendar/Gmail; Drive input files; Cloudflare Access sign-in). PRD docs/specs/hc20-connector-delivery.md (approved by Dan, answers recorded); ADR docs/decisions/0007-connector-delivery-and-access.md; slice rows HC-20a..f in ADR 0004. Mission hc20 is stopped: to continue, Dan says go to a new brief (new mission slug, e.g. hc20b, with carry-over PRD `hc20b-*` or direct Dan approval; see docs/policies/mission.md "Learned").

## State
- main has PR #1 merged (6095bd8). This branch has later commits (HC-20 PRD/ADR, landing feedback, HC-22 idea) not on main.
- Wave 1 work (not reviewed, not landed) saved in .factory/parked/: hc-20a.patch (outbox_items migration 0017, planEvents/applyEventResult, GET /outbox + POST /outbox/results, outboxSources hook in src/platform/feature.ts, Google calendar adapter removed, stand-in kept), hc-20b.patch (POST /api/automation/v1/input-files/holidays → proposed Dates + review item drive_proposed), acceptance-hc20.patch (tests/acceptance-pending/hc20-connector-delivery/delivery.test.ts.txt; c9 + part of c8 missing). Apply with `git am .factory/parked/<name>.patch` on a slice branch from this tip. Self-review notes: both look shippable; HC-20a gap: a digest failing 5 times raises no review item.
- Cross-slice to apply after HC-20b lands: src/features/review/domain/review.ts reasonLabel `if (reason === "drive_proposed") return "Uit Drive-bestand, graag controleren";`.
- Dan's feedback: landing page should show per-kind calendar toggles (tests optional) → recorded in docs/specs/landing-page.md, HC-22 (M2). Loves the week view.
- danfactory PR #2 (learnings PRD incl. CI YAML bug, gate trailers, smoke step) awaits Dan's approve in session_01JD4gekYsv8mQNgihA15aHh.

## Next steps (fresh session)
1. Re-brief Dan for the HC-20 build (remaining caps were $31/48 cont.; propose fresh caps), get his go typed in that session.
2. Apply patches to slice branches; reviewer on HC-20a and HC-20b (must be a real reviewer subagent spawned by the main agent); land with `slices.py land --slice HC-20a|HC-20b`; reasonLabel cross-slice; docs_index; push.
3. Wave 2 HC-20c (digest outbox, migrations/0018), HC-20d (automation/delivery/ run prompt + runbook); wave 3 HC-20e (Access sign-in, remove GOOGLE_*/ADAPTERS); HC-20f checklist; admit acceptance tests; karen + jenny; report.

## Watch out
- The main agent must spawn reviewers itself; a coordinator subagent cannot spawn agents and can't self-review (classifier refuses `Review: ship`).
- Long sessions are expensive: this one hit ~$65 of a $100 cap in 1 continuation because of context size. Start fresh, delegate early.
- Commit trailers in ONE final paragraph; `git commit -F` for quotes. Never write waivers/exemptions or remove CI checks yourself.
- Wait with foreground bounded `until` loops.
