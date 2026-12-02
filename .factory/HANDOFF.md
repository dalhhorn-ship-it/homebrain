# Handoff — 2026-12-01 (night) — HC-54/55 on main (6f36116); automations live

## State
- main = 6f36116 (near-duplicates HC-55, group prefix HC-54; migration 0030 live, d1_migrations id 24). Before: HC-51..53 from another session (0029_date_approved_at live). Work branch `claude/beautiful-babbage-m13cia` merged with main.
- Automations live: env `homebrain` (host homebrain.dalhhorn.workers.dev, both tokens as network secrets with path prefixes). Triage trig_01CohGDBbWkK8WjisRqX61Ks 06:24, delivery trig_01C3VLqdpRbPHJEko4ZGoAUM 07:15 (enabled; parents table = only Dan active). SENDER_ALLOWLIST incl. Dan's address. Groups: "Groep 6" and "Groep 6B" -> loui.
- 12 unknown_group review items (Klassenbrief 9/10, kid already set to Loui) wait for Dan's approval.
- Agent `ux-ui-designer` (Dan 2026-12-01): always for larger UI/UX features, after PRD, before test-writer.
- HC-56 (PRD triage-attachments approved 2026-12-02 incl. Word + SQL-injection guard; ADR 0021; spike S0 ok: Gmail attachments arrive as files, 12 MB tool cap): 39 acceptance tests admitted (729056b); developer building in a worktree; then review, Dan's yes, push. Security audit (full, standard, <=24 agents) runs in cloud session session_01JD4gehoe6E76pZ5Pus1NpX -> branch claude/security-audit-2026-12-02 + send_message back.
- Delivery 2026-12-02 07:15 ok: 20 events, attendees only Dan. 12 KB9/10 review items still open (Dan's approve did not persist?).
- Open for Dan: parent B (Settings), TD-013 token length, delete GOOGLE_*/ADAPTERS secrets and env homebrain-delivery, "Systeem" label rename (owner decision).

## How to work here
- PRD gate; exemptions dated (.factory/prd-exemption). Never edit tests/acceptance/** yourself; builder builds from PRD + CONTRACT.md without reading tests.
- Other sessions push to main and pick HC ids and migration numbers too: fetch and check before numbering. Docs have token budgets (DEPLOY-CHECKLIST, BACKLOG ~3000; this note counts toward 2500 always-loaded).
- Dan: plain Dutch, one recommendation, commands with `cd <folder> &&`.
