# 0002 — Operating model: software-product + automation-script at L3, autonomy on

> Status: accepted · Date: 2026-11-29

## Context
docs/GOAL.md: a family assistant with a daily Claude triage over Gmail and a responsive web app (phone, tablet, laptop) with database, calendar invites, digest and push. Children's school data; the app is internet-facing. Dan wants an autonomous build once specs are ready, and Phase 1 live before 19 Dec 2026.

## Options
1. automation-script primary (triage first, minimal UI) — cheaper, but the app carries most effort and risk.
2. software-product primary + automation-script secondary — matches where effort and risk sit.
3. Rigor L2 — faster, but the tree says L3 for child data on the public internet.

## Decision
Option 2 at rigor L3, proportionate (threat model, security audit before release, deploy checklist, rollback plan). Autonomy mode on; large builds run as an approved mission. Default stack TypeScript on Cloudflare Workers + D1, deployed via git (final stack in the architect's ADR). The Claude run writes only to the app API; the app alone writes calendars and sends email. Merge gate review required.

## Consequences
Easier: one deploy target, quiet and predictable outputs, injection can't reach outbound actions. Harder: about half a day of security work before release; Google OAuth setup for invites. Measure: GOAL acceptance criteria 1–7, invites per month, review/discard rate.
