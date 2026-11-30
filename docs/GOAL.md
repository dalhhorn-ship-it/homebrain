# Goal

> Parent OS (`parent-os`, formerly Home Copilot): a quiet family assistant that keeps school dates and family tasks in view without flooding calendars or phones. Agreed with Dan 2026-11-29. Inspiration (not a spec): docs/reference/copilothome/.

## Outcome
- A daily Claude run reads school and BSO email (full newsletters, in the assistant Gmail), plus the school year calendar, school holidays (region **north**) and national holidays, and sorts them into **Dates**, **Cards** (tasks with one owner), a short Dutch **summary** per email, and a **review queue** for anything uncertain.
- Fixed dates reach us as **calendar invites** from the assistant account: to **both personal calendars** (Dan's and the partner's Gmail), and the work-relevant ones to **work calendars**. A shared **Family** calendar on the assistant account is the master copy.
- Calendars hold only fixed points (study days, holidays, birthdays, family and school events we attend). Work calendars get only study days and school holidays (free) and events we attend in office hours (busy). Tests and to-dos never go in a calendar.
- A **web app** (responsive Dutch PWA: phone, tablet, laptop) for both parents, with top tabs **Overzicht · Kalender · Schema · Toetsen · Taken · Schoolnieuws · Things to do · Meer** (on a phone behind one "Menu" button) and a "+ Plan" button. Toetsen lists every test with 2–3 practise moments. Schoolnieuws summaries: Overzicht and the Schoolnieuws tab.
- **For the kids:** a printable A4 week per kid (Meer > Mijn week with a filter Loui / Edial / Allebei, one A4 landscape page for both kids, and the print page) and a **wall mode** on a tablet ("Mijn week": full screen, the kid's week, tasks ticked off on the wall; ADR 0016).
- Every automation run leaves a **run report** (what it read, made, skipped, sent on, cost, errors) under Meer → Automatisering and as one line per automation in the digest.
- A **Sunday digest** email replaces reading newsletters. Push only to a card's owner, only when due within 24h and not done.
- Validate interest from other parents (waitlist only): a separate public landing page (docs/specs/landing-page.md) that promises nothing; no other family's data enters the system.
- What changes: no surprise study days or tests, birthdays prepared in time, no debate over who owns what, and Loui sees what's coming.

## Users
- **Dan** (Android, Gmail + work calendar): sets it up, checks the app a few times a week, reads the digest.
- **Partner** (iPhone, Gmail + work calendar): same usage; installs the app on her home screen.
- **Loui** (Groep 6B, no own device): reads his printed week and the wall screen. No login.
- **Edial** (Groep 1/2B): subject of dates only.

## Artifact type
Automation (scheduled Claude triage over Gmail) + software product (hosted PWA with database, calendar invites, digest, web push).

## Constraints
- Target: Phase 1 live before the Christmas holiday (19 Dec 2026). No hard deadline.
- Budget: free tiers for hosting and database; a bounded daily Claude run (only new mail) and low token spend.
- Must use the assistant Google account (Gmail, Calendar). Drive is used read-only for one dedicated "Parent OS input" folder only. Runs in the cloud; Dan maintains it with Claude.
- Time zone Europe/Amsterdam; UI in Dutch. Full rebuild: copilothome is inspiration only.
- First data: the forwarded batch of ~40 school and BSO emails in the assistant inbox (2026-11-29).

## Risk profile
- **User data:** yes, children's school information. Private database, app login for the two parents only, no child details in work invites, real emails never committed (test fixtures are anonymised).
- **Money:** none.
- **Public internet:** the app is internet-facing behind a login. Emails are untrusted: the automation never acts on instructions in them and never emails anyone but us.
- **Regulated:** no (private household).
- **Lifetime:** years; must survive school-year rollovers (new groups each August).

## Acceptance criteria
1. Over one school term, zero study days, holidays or tests discovered with less than 2 days' notice.
2. Fewer than 8 new calendar invites per month on average; fewer than 3 per month to work calendars outside holiday periods.
3. Processing the Klassenbrief 4 sample on 2026-11-29 yields 2 tests in Toetsen, 2 practise plans, 0 calendar invites and a 3–5 bullet summary; re-processing yields nothing new.
4. The forwarded batch of ~40 emails yields only a handful of Dates (e.g. study day 17 Nov, Christmas holiday, changed closing days); surveys, price lists and staff news produce summaries only.
5. Every card older than 3 days has an owner; reassigning on one phone shows on the other immediately.
6. Under 10% of auto-created items are discarded or edited in the first 4 weeks.
7. After 6 weeks both parents say it's quieter than before, and Loui can tell what's coming this week from his page.

## Non-goals
- Loui or Edial logging in or having a device; any child-facing interactivity beyond the printed page and wall mode.
- A native app, phone screensaver or lock-screen widget.
- Replying to the school or BSO, or emailing anyone but us.
- Personal or work to-dos; reading work calendars; two-way calendar sync.
- WhatsApp integration; reading Dan's personal Drive (only the one "Parent OS input" folder may be read, read-only).

## First milestone
Phase 1: holidays (north) and study days imported; the forwarded batch and new mail triaged daily into Dates, Cards, summaries and the review queue; invites reach both personal calendars and Dan's work calendar; both parents use the app (Overzicht, Kalender, Toetsen, Taken, Meer, + Plan); Sunday digest arrives.

## Open questions
- Wall mode: is there a spare tablet, and where (kitchen = whole family, or Loui's room = his things only)?
- Partner's work calendar: wanted, and is it Outlook or Google?
- BSO days per child, and which BSO is current (the batch mentions CompaNanny Ripperda and Hero BSO Hoenstraat, and a contract end).
- Birthday lead time (default 14 days) and default owners per family side.
- Design system: keep the look, rewrite its English "drafts and sends" wording rules for Dutch, read-only use?
