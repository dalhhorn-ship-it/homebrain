# Handoff — 2026-11-29 — operating model chosen, next: mission brief (branch claude/confident-maxwell-mcc7n6)

## Task
Dan (PM, plain words, one recommendation) builds Home Copilot in homebrain. Dan: "full rebuild - only use this repo as inspiration and then we move to autonomous build as soon as the specs are set up for success". Inspiration: docs/reference/copilothome/.

## State
- docs/GOAL.md agreed (responsive web app on phone/tablet/laptop, invites to both personal Gmail calendars + Dan's work, Toetsen tab, Loui printable week + wall mode, region north).
- docs/OPERATING-MODEL.md + ADR 0002 agreed ("ok"): software-product + automation-script, L3, autonomy on, gate review required, Cloudflare Workers + D1 default. phase = build.
- BACKLOG M1 HC-1..16 sequenced and sized (42 human-days, target 2026-12-18, tight); M2 HC-17 push, HC-18 partner work calendar. No PRDs yet.
- First data: Gmail msg 1a226adff85ed405 (~40 forwarded .eml, mostly BSO). Real child data: never commit.
- Open: Cloudflare account (ask at first deploy); wall-mode tablet/location; design-system wording.

## Next steps
1. Post the mission brief (docs/policies/mission.md, docs/missions/_TEMPLATE.md) for M1: PRDs by mission, design, parallel build, morning report. Wait for Dan's clear yes.

## Watch out
- Don't write PRD-exemption/waiver lines yourself. Never push/merge to main.
- check.sh: 1 template self-test fails (TD-001).
