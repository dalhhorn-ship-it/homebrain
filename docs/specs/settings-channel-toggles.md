# PRD: Instellingen — what goes where (switches per kind and channel)

> Status: approved · 2026-11-30 · by user in chat ("akkoord"; open questions settled per the recommended answers) · Owner: product-manager · Backlog: M6 / HC-38

## Problem
Dan (2026-11-30): "schrijf een prd voor het instellingen menu, ik wil daar met sliders kunnen instellen welke zaken in de agenda gaan en doorgestuurd worden als calender invite, welke in het wallboard, welke in de weekly update". Today three places decide this in code or in three separate ways, and only one of them is configurable.

## What exists today (investigated)
- **Meer > Instellingen > Agenda (HC-23, approved, docs/specs/calendar-kind-settings.md):** checkboxes per date kind for three calendars (Gezin, Dan, Partner). Table `calendar_settings` (migration 0022), `src/features/invites/domain/settings.ts` (defaults = study_day, holiday, birthday, event; `mayEdit`: family editable by both parents, personal only by its owner). `familyTarget` (targets.ts:46) reads the family row. Unticking leaves sent invites (already built: they stay desired).
- **Personal rows (dan, partner) are stored but have no delivery target** (no calendarKey beyond family|work, ADR 0007). They do nothing today.
- **"In de agenda" and "calendar invite" are one thing:** one event on the Google family calendar, with both parents' addresses as attendees (`attendees: ctx.parents`), titled "Kidname: title", confirmed items only, family or work visibility. The app's own Kalender tab always shows all confirmed dates and is not affected by this PRD. So one column, not two.
- **Work calendar (Dan's work address) is fixed** (neutral titles, no child detail, ADR 0004) and stays out of scope.
- **Wallboard (HC-37, in progress, docs/specs/wallboard-my-week.md, ADR 0016):** blocks = schedule entries + the kid's confirmed family-visible dated items; tasks = taak/oefenen/meenemen. No setting yet.
- **Mails:** the Sunday digest (src/features/digest, hc-phase1-digest.md) and the new Saturday "komende week" mail (wallboard PRD slice B). Both are sent to parents only; no setting yet.
- **Kinds:** date kinds study_day, holiday, birthday, event, deadline, test, other (`DATE_KINDS`); schedule entries (school, BSO, sport); cards taak, oefenen, meenemen.

## Goal and success measure
Parents control from one screen what child data goes to which channel (GOAL: calm, parent-controlled planning; privacy by default). Success: Dan switches "Toetsen" on for Agenda and off for Wandscherm without a code change, and sees it take effect in the next delivery and render.

## Users and user stories
- As a parent, I want one overview of kinds against channels so that I know where each thing ends up.
- As a parent, I want to switch a kind on or off per channel so that the wall and mails are as calm as I want.
- As a parent, I want nothing to change until I flip a switch, and a way back to standard.

## Scope
- **Assumption:** "sliders" means on/off switches (role switch), not range sliders.
- **One screen, replacing the HC-23 Agenda screen** (Meer > Instellingen > "Wat gaat waarheen"): a matrix, row per kind, column per channel. Stored HC-23 data is kept and becomes the "Agenda + uitnodiging" column (family row). One screen, not two.
- **Columns:** Agenda + uitnodiging (Google family calendar and its invite to both parents), Wandscherm (wall "Mijn week" print and view), Weekmail.
- **"Weekmail" governs both mails** (Sunday digest and Saturday week mail): one column, both mails are the same weekly overview of the week ahead. Recommended; see Q1.
- **Rows and defaults (equal today's behaviour; verify per cell with a regression test):**

| Row | Agenda | Wandscherm | Weekmail |
|---|---|---|---|
| Studiedagen, Vakanties, Verjaardagen, Afspraken | on | on | on |
| Toetsen | off | on | on |
| Deadlines, Overig | off | as shipped by HC-37 | as digest today |
| Schema (school, BSO, sport) | not applicable | on | on |
| Taken, Oefenen, Meenemen (three rows) | not applicable | on | as digest today |

  Not-applicable cells render disabled with a dash (cards never become calendar events, per HC-23). Exact wall and digest defaults are read from the code at build time; the rule is "no visible change at install".
- **Per household, not per parent:** a family-wide setting; either signed-in parent may change it (replaces HC-23's per-owner personal rows).
- **Personal rows (dan, partner):** hidden from the UI, data kept, not deleted. Reviving personal calendars is a separate item once personal targets exist.
- **"Standaard herstellen"** resets all switches (with a confirm step).
- **Applies to future deliveries and renders.** Items already on the calendar stay; nothing is deleted or cancelled retroactively (consistent with HC-23). Mails and the wall are rendered fresh, so they follow at once.
- **Audit and security:** only signed-in parents; each change is logged (who, when, kind, channel, old, new) and visible in the existing run/audit log; ADR 0005 kill switches (PAUSED) still win over any switch.

## Non-goals
Per-kid or per-item overrides; new channels (push, WhatsApp); changing who receives mail or invites; send times; work calendar rules; school news summaries and things-to-do ideas (they are not dated items; revisit if Dan wants them gated); cancelling already sent invites.

## Acceptance criteria
1. Given a fresh install, when the settings are loaded, then every cell equals today's behaviour; planner, wall render and both mails produce output identical to before for a fixture with all kinds (regression tests).
2. Given Agenda is switched on for Toetsen, when the planner runs, then a confirmed test gets a family event "Kidname: title" with both parents as attendees; unconfirmed items are still never planned.
3. Given Wandscherm is switched off for Toetsen, when the wall and the print render, then no test blocks appear for any kid; schedule entries and other kinds are unaffected.
4. Given Weekmail is switched off for a kind, when the Sunday digest and the Saturday mail build, then that kind is absent from both; a mail with nothing left still follows the existing empty-week rule.
5. Given a kind switched off for Agenda after its invite was sent, then the invite is untouched and no cancel is queued.
6. Given the screen on desktop, then a matrix with a labelled switch per applicable cell; on a phone one card per kind with its switches; every switch has `role="switch"`, an accessible name "<kind> in <channel>", `aria-checked`, a 44 px target and toggles by keyboard (Space).
7. Given a toggle, then it saves at once with a confirmation; on failure it reverts and shows a message (DOM test).
8. Given not-applicable cells, then they are not interactive and a PUT for them returns 400.
9. Given an unknown kind or channel, then 400 and nothing stored; unauthenticated 401; a signed-in parent 200.
10. Given any change, then an audit entry (who, when, kind, channel, old, new) exists.
11. Given PAUSED is set, then no invite or mail is sent regardless of the switches.
12. Given "Standaard herstellen" is confirmed, then all cells return to defaults and one audit entry records it.
13. Given the HC-23 data, when the new screen loads, then the existing family rows show as the Agenda column; no migration loses data.
14. Given work targets, when any switch changes, then their output is unchanged.

## UX / behaviour notes
Dutch labels: Agenda + uitnodiging, Wandscherm, Weekmail. Helper text under the Agenda column: "Geldt voor nieuwe en gewijzigde data. Bestaande uitnodigingen blijven staan." Short note under Agenda and Weekmail: "Hiermee bepaal je welke gegevens van de kinderen de app verlaten." Toetsen on Agenda may raise the monthly invite noise budget (unchanged).

## Risks and assumptions
- Riskiest: "no visible change at install" needs each channel's current filter extracted into a named default; the wall and digest filters are not yet settings-shaped. Test with fixtures first.
- Settings must be read by wall (HC-37, in progress) and mail code owned by other work; conflicts if done in parallel.
- Assumption: Saturday mail should follow Weekmail (see Q1).

## Effort and sequencing
M overall. Depends on HC-23 (done) and HC-37 (wallboard must land first). Slices: (1) generalised settings store and API (channel dimension, audit, defaults, restore) plus Agenda column ported; (2) the matrix and phone UI, replacing the HC-23 screen; (3) Weekmail column wired into digest and Saturday mail; (4) Wandscherm column wired into wall and print.

## Open questions
1. Does the Saturday week mail follow "Weekmail" (with the Sunday digest), or "Wandscherm" because it is the printable wall view? Recommended: Weekmail, one column for both mails.
2. Unswitching Agenda: leave existing invites (recommended, as HC-23) or cancel future ones?
3. Personal calendars (Dan, Partner): hide the unused rows now (recommended) or keep them on screen as "binnenkort"?
