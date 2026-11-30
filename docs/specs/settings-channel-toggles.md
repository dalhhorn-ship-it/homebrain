# PRD: Instellingen — what goes where (switches per kind and channel)

> Status: approved · 2026-11-30 · by user in chat ("akkoord"; open questions settled per the recommended answers) · revision 1 approved 2026-11-30 by user in chat ("ok voor de herziening"; one Weekmail column, per the recommendation) · Owner: product-manager · Backlog: M6 / HC-38

## Revision 1 (2026-11-30, approved by Dan: "ok voor de herziening")
The design check (ADR 0017) compared the default matrix with the code. It did not match today's behaviour, and the governing rule is "defaults equal today's behaviour; nothing changes until a switch is flipped". Changes, each marked "(rev 1)" below:
- Wandscherm defaults corrected: Verjaardagen, Deadlines and Overig are OFF (never on the wall today). The old table had Verjaardagen on.
- Weekmail: the Sunday digest shows all kinds and all open cards; the Saturday mail is the wall's week. Rule: the Saturday mail shows a kind only if Wandscherm AND Weekmail are both on; the Sunday digest follows Weekmail alone. Weekmail can hide things in both mails but cannot add to the Saturday mail what the wall hides.
- "Afspraken" on the wall keeps its rule (only events someone attends: own kid or no kid). The switch decides the kind, not that rule.
- Switching Verjaardagen, Deadlines or Overig ON for the wall is new visible behaviour (own kid and items without a kid, tags Verjaardag/Deadline/Overig); it appears only when Dan flips the switch.
- Change log moves out of the Automatisering run log into its own small log under the matrix (last 20).
- Storage and build order made explicit. Changed ACs: 1, 3, 4, 10, 12; new ACs: 15, 16, 17.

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
- **"Weekmail" governs both mails (rev 1):** the Sunday digest follows Weekmail alone; the Saturday week mail shows a kind only if Wandscherm AND Weekmail are both on. One column. See Q1.
- **Wall keeps its own rules (rev 1):** a switch is a kind gate only. "Afspraken" on the wall still shows only events someone attends (own kid or no kid); the switch decides whether events appear at all. Turning Verjaardagen, Deadlines or Overig on shows them for the own kid and for items without a kid, with their own tags: new visible behaviour, only after a flip.
- **Rows and defaults (rev 1: verified against the code, see ADR 0017):**

| Row | Agenda | Wandscherm | Weekmail |
|---|---|---|---|
| Studiedagen, Vakanties | on | on (as day note) | on |
| Verjaardagen (rev 1) | on | **off** | on (digest only, as the wall is off) |
| Afspraken | on | on (only attended events) | on |
| Toetsen | off | on | on |
| Deadlines, Overig (rev 1) | off | **off** | on (digest only, as the wall is off) |
| Schema (school, BSO, sport) | not applicable | on | on (Saturday mail only; the digest has no schedule) |
| Taken, Oefenen, Meenemen (three rows) | not applicable | on | on |

  Not-applicable cells render disabled with a dash (cards never become calendar events, per HC-23). The rule is "no visible change at install".
- **Per household, not per parent:** a family-wide setting; either signed-in parent may change it (replaces HC-23's per-owner personal rows).
- **Personal rows (dan, partner):** hidden from the UI, data kept, not deleted. Reviving personal calendars is a separate item once personal targets exist.
- **"Standaard herstellen"** resets all switches (with a confirm step).
- **Applies to future deliveries and renders.** Items already on the calendar stay; nothing is deleted or cancelled retroactively (consistent with HC-23). Mails and the wall are rendered fresh, so they follow at once.
- **Audit and security:** only signed-in parents; each change is logged (who, when, kind, channel, old, new) in its own small log shown under the matrix (last 20), not in the Automatisering run log (rev 1); ADR 0005 kill switches (PAUSED) still win over any switch.

## Non-goals
Per-kid or per-item overrides; new channels (push, WhatsApp); changing who receives mail or invites; send times; work calendar rules; school news summaries and things-to-do ideas (they are not dated items; revisit if Dan wants them gated); cancelling already sent invites.

## Acceptance criteria
1. (rev 1) Given a fresh install, when the settings are loaded, then the defaults are exactly the table above (Wandscherm off for Verjaardagen, Deadlines, Overig; Weekmail all on), and planner, wall, print, Sunday digest and Saturday mail produce output identical to before for a fixture with all kinds (regression tests).
2. Given Agenda is switched on for Toetsen, when the planner runs, then a confirmed test gets a family event "Kidname: title" with both parents as attendees; unconfirmed items are still never planned.
3. (rev 1) Given Wandscherm is switched off for Toetsen, when the wall and the print render, then no test blocks appear for any kid; schedule entries and other kinds are unaffected. Switching off Vakanties hides only the day note, never brings school blocks back.
4. (rev 1) Given Weekmail is switched off for a kind, then that kind is absent from the Sunday digest and the Saturday mail. Given Weekmail is on but Wandscherm is off for a kind, then it is in the digest and absent from the Saturday mail. A mail with nothing left still follows the existing empty-week rule.
5. Given a kind switched off for Agenda after its invite was sent, then the invite is untouched and no cancel is queued.
6. Given the screen on desktop, then a matrix with a labelled switch per applicable cell; on a phone one card per kind with its switches; every switch has `role="switch"`, an accessible name "<kind> in <channel>", `aria-checked`, a 44 px target and toggles by keyboard (Space).
7. Given a toggle, then it saves at once with a confirmation; on failure it reverts and shows a message (DOM test).
8. Given not-applicable cells, then they are not interactive and a PUT for them returns 400.
9. Given an unknown kind or channel, then 400 and nothing stored; unauthenticated 401; a signed-in parent 200.
10. (rev 1) Given any change, then a log entry (who, when, kind, channel, old, new) exists, is shown under the matrix (last 20), and does not appear in the Automatisering run log or the digest.
11. Given PAUSED is set, then no invite or mail is sent regardless of the switches.
12. Given "Standaard herstellen" is confirmed, then all cells return to defaults and one log entry records it (rev 1: own change log).
13. Given the HC-23 data, when the new screen loads, then the existing family rows show as the Agenda column; no migration loses data.
14. Given work targets, when any switch changes, then their output is unchanged.
15. (rev 1, new) Given Wandscherm Afspraken is on, then the wall still shows only events someone attends (own kid or no kid); Afspraken off hides all events.
16. (rev 1, new) Given Wandscherm is switched on for Verjaardagen, Deadlines or Overig, then they show for the own kid and for items without a kid, tagged Verjaardag, Deadline, Overig; items of other kids never show; with the switch off (default) nothing shows.
17. (rev 1, new) Given the storage, then the settings table is unchanged and one new table holds the change log (migration 0026); the migration is applied live only after Dan's explicit yes at ship time.

## UX / behaviour notes
Dutch labels: Agenda + uitnodiging, Wandscherm, Weekmail. Helper text under the Agenda column: "Geldt voor nieuwe en gewijzigde data. Bestaande uitnodigingen blijven staan." Short note under Agenda and Weekmail: "Hiermee bepaal je welke gegevens van de kinderen de app verlaten." Toetsen on Agenda may raise the monthly invite noise budget (unchanged).

## Risks and assumptions
- Riskiest: "no visible change at install" needs each channel's current filter extracted into a named default; the wall and digest filters are not yet settings-shaped. Test with fixtures first.
- Settings must be read by wall (HC-37, in progress) and mail code owned by other work; conflicts if done in parallel.
- (rev 1) Assumption: Saturday mail shows a kind only if Wandscherm and Weekmail are both on (see Q1). Weekmail "on" for Verjaardagen, Deadlines, Overig therefore reaches only the digest until the wall is switched on.

## Effort and sequencing
M overall. Depends on HC-23 (done) and HC-37 (wallboard must land first). Order (rev 1): (1) settings store, API, change log and Agenda column ported (migration 0026, needs Dan's yes live); (2) the matrix and phone UI, replacing the HC-23 screen; (3) Wandscherm wired into wall and print; (4) Weekmail wired into digest and Saturday mail.

## Open questions
1. (rev 1) Saturday mail: keep one Weekmail column with the rule "Saturday shows a kind only if Wandscherm AND Weekmail are on" (recommended: simple, no visible change at install), or add a fourth column "Zaterdagmail" (more control, a wider matrix, more switches to explain)?
2. Unswitching Agenda: leave existing invites (recommended, as HC-23) or cancel future ones?
3. Personal calendars (Dan, Partner): hide the unused rows now (recommended) or keep them on screen as "binnenkort"?
