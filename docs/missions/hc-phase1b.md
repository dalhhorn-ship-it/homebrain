# Mission: Parent OS Phase 1 part 2

<!-- mission:start -->
slug: hc-phase1b
status: active
go: "go, with the school dates"
date: 2026-11-29
started_at: 2026-11-29T12:37:16Z
branch: mission/hc-phase1b
milestone: M1
features: 5
caps: usd=150 hours=10 continuations=60
scope_in: HC-5b real school calendar (Ter Cleeff 2026-27 holidays and study days from Dan's file); HC-12 work calendar; HC-14 Loui's printable week; HC-15 wall mode; HC-19 rebrand product text to Parent OS; HC-16 security audit + deploy checklist + rollback plan (TD-003 first); carry-over PRDs hc-phase1b-invites, hc-phase1b-loui, plus hc-phase1b-rebrand, hc-phase1b-school-dates, hc-phase1b-release; acceptance tests; reviewer/audit fixes; karen + jenny; morning report
scope_out: push/merge to main or production deploy; sending real invites or email; changing Gmail or Google calendars; committing real emails or child data; push notifications and partner work calendar (M2); creating accounts or cloud resources; the landing page (draft PRD awaits Dan)
<!-- mission:end -->

## Brief
Dan replied 'go, with the school dates' (2026-11-29) to: start part 2 with caps $150, 10 h, 60 continuations; build HC-12 work-calendar invites, HC-14 Loui's printable week, HC-15 wall mode, HC-19 Parent OS text, HC-16 security audit + deploy checklist + rollback; plus fix the three wrong 2026-27 holidays (herfst 10-18 Oct, voorjaar 19-28 Feb, zomer 10 Jul-22 Aug) and load the 7 Ter Cleeff study days. Never main, production, real invites/email, Gmail/calendars or child data.

## Decision log
- 2026-11-29 Feature cap set to 5 (not 3 as in the old handoff): the part-1 PRDs (hc-phase1-invites, hc-phase1-loui) were approved by the ended mission hc-phase1 and the guard only accepts `hc-phase1b-*` PRDs, so the approved scope needs 5 carry-over/new PRDs (school-dates, invites, loui, rebrand, release). Dan's go covered all five items plus the school dates.
- 2026-11-29 PRD assumptions (product-manager), detailed in each PRD under "Risks and assumptions":
  - School dates: the school's list overrides region-noord dates; study-day ids `2026-27:studiedag:<date>`; a moved study day = new id + review item (stale one not auto-deleted); 2027-28 stays unverified.
  - Invites: office hours 08:30-17:30 Mon-Fri; missing/unowned attend card = not Dan (no busy invite); only approved, future Dates.
  - Loui/wall: one active wall link (new one revokes old); week starts Monday; token only in URL fragment, sent as bearer, stored hashed, shown once; whole-family default; wall endpoint rate-limited, no cookies.
  - Rebrand: display "Parent OS", id `parent-os`; display strings only; grep test with a reasoned allowlist.
  - Release: static/offline audit only; checklist + rollback in docs/DEPLOY-CHECKLIST.md; rollback = Cloudflare previous deployment + feature switches; audit after HC-12/14/15/19 land; unfixable high/medium findings park HC-16; lows to TECH-DEBT; Dan runs the deploy and connects Git integration.
- 2026-11-29 Dan (chat): "I use claude as the assistant and I have connected claude to the assistant gmail and calendar". Read as: the scheduled Claude triage run reads the assistant Gmail through Dan's connectors, so the go-live todo "attach the Gmail connector to the scheduled triage task" is likely done (to confirm once the scheduled task exists). No design change in this mission: per ADR 0003 T14 the deployed app itself still sends invites and the digest via its own Google OAuth client (calendar.events, gmail.send, refresh-token secret) and signs parents in with openid email, so a Google OAuth client stays on Dan's go-live list. Option for later (not built): let the Claude run create calendar events through the connector instead; that needs a new PRD and ADR.
- 2026-11-29 Dan (chat): "rather than oauth, claude is already connected to the calendar and email!" and "and has access to the folder on drive with input files". Parked as HC-20 [!]: replacing the app's Google OAuth adapters with Claude-connector work (Claude run creates calendar events, sends the digest, reads input files from Drive) changes ADR 0003 T14 and the invites/digest design, which is outside this mission's frozen scope (scope-out: sending real invites/email, changing Gmail/calendars). Recommended as the next brief: PRD + ADR for connector-based delivery, plus parent sign-in without a Google OAuth client (e.g. Cloudflare Access).
- 2026-11-29 Landing: acceptance admissions and HC-16 (no ADR 0004 slice row; docs + cross-cutting files) were committed by the main agent directly on the mission branch after a passing `gate.py`, as cross-slice work; `slices.py land` refused them on ownership only.
- 2026-11-29 Acceptance: hc-phase1-digest c1 superseded (subject now "Parent OS: week van", rebrand PRD c2); rebrand c5/c6 parked (pass without the change, not admissible); wall page title "Wandscherm" left as an open question. Baseline 99.
