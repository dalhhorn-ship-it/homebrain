# Backlog

> Milestones and work items; the dashboard reads this file. Seeded by `choose-path`, ticked off as part of every task's definition of done.

Format: one `## Milestone: <name>` heading per milestone (optional `(target: YYYY-MM-DD)`), then items:
`- [ ]` todo · `- [~]` in progress · `- [x]` done · `- [!]` blocked · `- [-]` dropped. Optional `(S|M|L)` size and `#tags`. Optional item ID right after the checkbox (`ABC-n`, e.g. `- [ ] OBS-1 Title`); commits then carry a `Refs: ABC-n` trailer so the Traceability tab can link them.
Optional markers: `(release: vX.Y)` on an item or milestone heading (planned release, Releases view) and `(after: ABC-n)` on an item (Gantt dependency); the dashboard strips them from titles.
Roadmap tab: item order here is the proposed sequence (numbered 1..N across both lanes); an optional `> Sequence: <why>` line under a milestone heading explains it, and a `docs/specs/<slug>.md` link on an item shows its PRD status. Tag technical work `#foundation` (or `#arch`, `#infra`, `#runway`, `#debt`, `#quality`, `#ci`, `#security`, `#process`) to put it in the technical-foundation lane; everything else counts as user value.

## Milestone: M0 — Project set up (target: )
- [x] SET-1 Goal agreed (docs/GOAL.md) #process
- [ ] SET-2 Operating model chosen (docs/OPERATING-MODEL.md) #process
- [ ] SET-3 Test command and CI green (S) #quality

## Milestone: M1 — Phase 1: quiet family copilot live (target: 2026-12-18)
> Sequence: items are known scope from docs/GOAL.md; PRDs and order come from product-manager after choose-path.
- [ ] HC-1 Data foundation: Dates, Cards, summaries, review queue, kids and group mapping #foundation
- [ ] HC-2 Yearly import: school holidays (north), national holidays, school year calendar
- [ ] HC-3 Daily triage of school and BSO mail, incl. the forwarded batch of ~40 emails
- [ ] HC-4 Calendar invites to both personal calendars and Dan's work calendar, Family calendar as master
- [ ] HC-5 Phone app: Overzicht, Kalender, Toetsen, Taken, Meer, + Plan, login for both parents
- [ ] HC-6 Sunday digest email
- [ ] HC-7 Loui's printable week and wall mode
