# Handoff — 2026-12-03 — quiet holiday fix on main (248f13f)

## State
- main = 6f36116 (near-duplicates HC-55, group prefix HC-54; migration 0030 live, d1_migrations id 24). Before: HC-51..53 from another session (0029_date_approved_at live). Work branch `claude/beautiful-babbage-m13cia` merged with main.
- Automations live: env `homebrain` (host homebrain.dalhhorn.workers.dev, both tokens as network secrets with path prefixes). Triage trig_01CohGDBbWkK8WjisRqX61Ks 06:24, delivery trig_01C3VLqdpRbPHJEko4ZGoAUM 07:15 (enabled; parents table = only Dan active). SENDER_ALLOWLIST incl. Dan's address. Groups: "Groep 6" and "Groep 6B" -> loui.
- 12 unknown_group review items (Klassenbrief 9/10, kid already set to Loui) wait for Dan's approval.
- Agent `ux-ui-designer` (Dan 2026-12-01): always for larger UI/UX features, after PRD, before test-writer.
- main = 561e776: HC-56 attachments (PDF/image/docx) + SQL guard (ADR 0021) + security audit 2026-12-02 fixes (docs/security/audit-2026-12-02.md; lead 2 backfill = TD-060; residual risks TD-061/062). Two stale admitted ids in triage-attachments (old c8 403, old zip-bomb title) remain: retiring them was blocked by the session's classifier; Dan chose to leave them.
- Delivery 2026-12-02 07:15 ok: 20 events, attendees only Dan. 12 KB9/10 review items still open (Dan's approve did not persist?).
- Open for Dan: parent B (Settings), TD-013 token length, delete GOOGLE_*/ADAPTERS secrets and env homebrain-delivery, "Systeem" label rename (owner decision).

## How to work here
- PRD gate; exemptions dated (.factory/prd-exemption). Never edit tests/acceptance/** yourself; builder builds from PRD + CONTRACT.md without reading tests.
- Other sessions push to main and pick HC ids and migration numbers too: fetch and check before numbering. Docs have token budgets (DEPLOY-CHECKLIST, BACKLOG ~3000; this note counts toward 2500 always-loaded).
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
- 2026-12-03 INCIDENT fixed: holiday/study_day -> Family calendar without attendees, notify:false, PROMPT notificationLevel NONE (main 248f13f, Dan said Push). 48 existing events stripped of attendees silently. Delivery trigger re-enable AFTER deploy-watcher confirms live; then verify next run (5 pending creates + ~48 quiet updates) sends no attendees. Residual: quiet match is a payload substring (compact JSON).

<!-- auto-snapshot:start -->
## Auto snapshot before compaction (2026-12-03 18:37 UTC, auto)
- Branch: claude/beautiful-babbage-m13cia @ 5743e5a
- Uncommitted: none
- In progress/blocked (BACKLOG): HC-56 Triage reads attachments (PDF, images, Word) safely; SQL injection hardening (M) (docs/specs/triage-attachments.md); LP-1 Landing page as its own deploy (landing/, own Workers project + KV waitlist, fast track L1): Parent OS as a second brain that runs the household, with a "choose what lands in your calendar" demo (docs/specs/landing-page.md) (M); LP-2 Landing hero visual "Noise in, calm out": animated second-brain picture in the hero, NL and EN, whole site dark only, self-hosted fonts (docs/specs/landing-hero-visual.md) (M)
- Last commits: 5743e5a chore: exemption for quiet holiday events | 4356588 chore: handoff (delivery paused: holiday invite mails) | 1d261de chore: handoff (HC-56 on main)
<!-- auto-snapshot:end -->
