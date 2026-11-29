# Goal

The agreed goal for Home Copilot: a quiet family assistant that keeps the important dates and tasks in view without flooding calendars or phones. Full detail: `docs/superpowers/specs/2026-11-29-home-copilot-prd.md`.

## Outcome

- School newsletters, BSO emails, the school year calendar, school holidays and national holidays are read and sorted automatically by a daily Claude run.
- A shared **Family** Google Calendar (on the assistant account) holds only fixed points in time: study days, holidays, birthdays, family events, and school events we attend.
- Dan's **work calendar** receives only what changes his working day: study days and school holidays (as free), plus school events he attends during office hours (as busy).
- A **cockpit** web app on both phones: add plans (with suggested prep tasks), a **calendar tab** with every date (including tests and theme weeks), a **kanban board** with a clear owner per card (Dan / partner / unassigned), and a **school news** section with a short Dutch summary of every newsletter (so nobody reads the originals), and a review queue for anything uncertain.
- A **weekly digest** replaces reading newsletters. Push notifications only for "due within 24h, not done", and only to the owner.
- What changes: no more surprise study days or tests, birthdays prepared in time, and no debate over who was supposed to do it.

## Users

- **Dan** (Android): sets it up; checks the cockpit a few times a week; reads the Sunday digest. Today: Google Calendar, work calendar, email, school app.
- **Partner** (iPhone): same usage; installs the cockpit on her home screen. Today: own calendar, email, school app.
- Kids are subjects of the data, not users: Loui (Groep 6B) and Edial (Groep 1/2B).

## Artifact type

Automation (scheduled Claude triage over Gmail and Calendar) + software product (small hosted PWA cockpit with database and web push).

## Constraints

- No hard deadline; target Phase 1 live before the Christmas holiday (19 Dec 2026).
- Budget: free tiers for hosting and database; a bounded daily Claude run (only new emails) plus a weekly digest. Low token spend.
- Must use: the assistant Google account (Gmail, Calendar). Drive stays unused until it's reconnected to the assistant account.
- Runs in the cloud. Dan maintains it, with Claude's help.
- Time zone Europe/Amsterdam; UI in Dutch.

## Risk profile

- **User data:** yes. Children's school information and family dates. Private database, login on the cockpit, no child details in work invites.
- **Money:** none.
- **Public internet:** the cockpit is internet-facing behind a login. Inbound emails are untrusted: the automation never sends email to others or acts on instructions inside emails.
- **Regulated:** no (private household use).
- **Lifetime:** years. It has to survive school-year rollovers.

## Acceptance criteria

1. Over one school term, zero study days, holidays or tests discovered with less than 2 days' notice.
2. Family calendar gets fewer than 8 new entries per month on average; work calendar fewer than 3 per month outside holiday periods.
3. Processing the sample Klassenbrief 4 on 2026-11-29 yields 2 test dates in the cockpit, 2 practise cards, 0 calendar entries and a 3–5 bullet summary. Re-processing yields nothing new.
4. Over 6 weeks, neither of us needs to open an original newsletter to know what's in it.
5. Every card older than 3 days has an owner; reassigning on one phone shows on the other immediately.
6. Under 10% of auto-created items are discarded or edited in the first 4 weeks.
7. After 6 weeks both of us say it's quieter than before.

## Non-goals

- Kids as users or child-facing views.
- Replying to the school or BSO, or sending email to anyone but us.
- Personal or work to-do management. Family tasks only.
- Reading work calendars or two-way calendar sync.
- WhatsApp integration.
- Reading Dan's personal Google Drive.

## First milestone

The school year 2026–27 holidays and study days are in the Family calendar (and Dan's work calendar). New school newsletters are triaged daily into a cockpit summary, cockpit dates, board cards and a review queue. Both of us can add plans, see the calendar tab, and own cards on our phones, and the Sunday digest arrives.

## Open questions

- School-holiday region (north/middle/south)?
- Do newsletters and BSO emails reach the assistant inbox in full, directly or via forwarding?
- Does the partner want her work calendar fed? Which calendar systems do your workplaces use?
- BSO days and BSO sender, for attribution.
- Does the partner have a Google account? This decides calendar sharing and cockpit login.
- Birthday lead time (default 14 days) and default owners per family side.
- Confirm approach: hosted PWA + Claude automation (recommended) vs Google-only.
