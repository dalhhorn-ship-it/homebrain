# PRD: Calendar settings per date kind

> Status: approved · 2026-11-30 · by user in chat ("ok check en bouw door", open questions on their recommended defaults) · Owner: product-manager · Backlog: M2 / HC-23

## Problem
Dan (2026-11-30): "Can I as a setting choose whether to add toetsen to the family calendar? In the app." Today a fixed list decides which dates become calendar events: `CALENDAR_KINDS` = study_day, holiday, birthday, event (src/features/invites/domain/targets.ts:28; `isCalendarLevel` :29, `familyTarget` :47). test, deadline and other never reach a calendar, and the parents cannot change that.

## Goal and success measure
Parents decide in the app which date kinds land in which calendar, so the calendar matches how the family works (GOAL: calm, parent-controlled planning). Success: Dan ticks "Toetsen" for Gezin and the next planned test appears as an invite without a code change.

## Users and user stories
- As a parent, I want to tick "Toetsen" for the Family calendar so that tests show up where the whole family looks.
- As a parent, I want my personal calendar to have its own choices so that I only get what I need.
- As a parent, I want nothing to change until I tick something.

## Scope
- Meer → Instellingen → Agenda. One block per calendar: Gezin (Family master), Dan (personal), Partner (personal). Checkboxes per date kind: toetsen, studiedagen, vakanties, verjaardagen, afspraken, deadlines, overig (the seven `DATE_KINDS`, src/core/model.ts:6).
- Defaults equal today's behaviour: Gezin and personal rows have studiedagen, vakanties, verjaardagen, afspraken ticked; toetsen, deadlines, overig unticked.
- Storage in D1: new table `calendar_settings (calendar, kind, enabled, updated_by, updated_at)` in migration `0022_calendar_settings.sql` (0021 is taken). Only rows that differ from the default need to exist.
- API `GET/PUT /api/app/settings/calendars`. Either parent may edit the Gezin row; a parent may edit only their own personal row (403 otherwise). Rule stated: shared calendar = shared control, personal = personal.
- The invite planner reads the settings instead of the fixed list (`isCalendarLevel` takes the enabled kinds for the target).
- Applies to new and changed dates from the next planning run. Existing invites stay.
- Task and practise cards never go to calendars, and there is no checkbox for them.

## Non-goals
- Work calendars stay fixed (study days and school holidays free, attended events in office hours busy, no kid details); not configurable here.
- No one-click "ook bestaande toetsen toevoegen", and no removal of existing invites when a box is unticked.
- No per-kid or per-subject filters.

## Acceptance criteria
1. Given a fresh install, when GET settings, then each calendar returns the default kinds above (planner domain: output of the planner is identical to today for a fixture of all seven kinds).
2. Given Gezin has "toetsen" ticked, when the planner runs on a confirmed test, then `familyTarget` returns a desired event for it with the usual "Kidname: title" format and no kid detail beyond first name.
3. Given "toetsen" unticked (default), when the planner runs, then no event for a test is planned.
4. Given an unconfirmed date, when any kind is ticked, then it is still not planned (status rule unchanged).
5. Given parent A, when A PUTs the Dan personal row, then 200; when A PUTs the Partner row, then 403. Either parent may PUT the Gezin row.
6. Given an unknown kind or calendar in a PUT, then 400 and nothing is stored; an unauthenticated call gets 401.
7. Given a test was ticked, planned and queued, when it is unticked, then the existing delivery is untouched and no cancel is queued.
8. Given Meer → Instellingen → Agenda, when the page renders, then there are three calendar blocks with seven labelled checkboxes each, reflecting stored state, and toggling one saves and shows a confirmation; tasks/practise are not listed (DOM test).
9. Given the work targets, when any setting changes, then their output is unchanged.

## UX / behaviour notes
Short Dutch helper text under each block: "Geldt voor nieuwe en gewijzigde data. Bestaande uitnodigingen blijven staan." Error state: failed save reverts the checkbox and shows a message. The existing noise budget (invites per month) still applies; ticking toetsen may raise volume, so show the helper text on that box.

## Risks and assumptions
- Real invites are not live yet (automation/delivery/config.json still has REPLACE_WITH_ calendar ids), so the setting has no visible effect until that is configured. Test via planner domain, API and DOM until then.
- ADR 0007 outbox payloads know only `calendarKey` family|work. Personal calendars need new keys, allowlist entries and delivery config; that is the largest unknown and is sized into the M estimate only if answered "yes" below.
- Assumption: toetsen on a shared calendar may exceed the monthly noise budget; budget behaviour is unchanged.

## Effort and sequencing
M. Slices: (1) table, migration 0022, planner reads settings for Family, API; (2) Instellingen → Agenda UI; (3) personal targets, only if Q1 is "yes". Depends on nothing; going live depends on delivery config.

## Open questions
1. Do the personal calendars (Dan, Partner) exist as delivery targets yet? Default: no; slices 1-2 ship all three rows in UI and storage, but personal rows only take effect once personal targets are added (a later item).
2. Unticking: leave existing invites (default) or cancel them? Default: leave.
3. Should deadlines be offered at all, given they are to-dos? Default: yes, shown but unticked.
