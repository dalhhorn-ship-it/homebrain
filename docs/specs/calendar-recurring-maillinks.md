# PRD: Calendar holidays, recurring Saturday activities, "Open mail" links

> Status: draft · Owner: product-manager · Backlog: M5 / HC-28

## Problem
Dan (2026-11-30) misses three things. School holidays are not visible in Kalender/Overzicht, so planning around them is guesswork. The boys' fixed Saturday sports (Loui karate, Edial judo, 09:45) exist nowhere because the app has no recurrence (src/core/model.ts has single/ranged Dates only). Important items from mail carry no way back to the original mail, so parents cannot check the source.

## Goal and success measure
Parents see holidays and weekly routines at a glance and can open the source mail of anything important (GOAL: one calm, trustworthy overview). Success: Dan sees all three in the live app without asking where things are.

## Users and user stories
- As a parent, I want holiday days tinted in the calendar so I see free weeks immediately.
- As a parent, I want the Saturday sports to appear every week so I don't enter them by hand.
- As a parent, I want an "Open mail" link on important items so I can read the original in my own Gmail.

## Scope
**A. Holiday tint.** Every day inside a Date of kind `holiday` (start..end) or `study_day` gets a distinct background tint in Kalender and the Overzicht agenda; the name shows once per span (first visible day of the span in the view). Light and dark theme, text/background contrast >= 4.5:1.

**B. Recurring activity (smallest design).** New "recurring activity" record: title, kid, weekday, start time, duration, first date, until date (optional). Occurrences are generated for display only (Kalender, Overzicht), never stored per day. Seed two records: Loui karate, Saturdays 09:45, no end; Edial judo, Saturdays 09:45, until 2027-02-27. Minimal create/edit/stop UI is NOT included; seeding via data import/migration is enough in this slice.

**C. Open mail link.** Items with a `mail` source link and marked important (Dates of any kind, Cards; summaries optional) show "Open mail" on agenda cards, kanban cards and inspector, and review items. The link is a Gmail search by RFC 822 Message-ID: `https://mail.google.com/mail/u/0/#search/rfc822msgid%3A<id>` (works in any mailbox holding the mail). Needs the triage payload (`mailSchema`, src/features/triage/domain/triage.ts:56) and automation/triage/PROMPT.md to pass the RFC Message-ID, stored with processed_mail/source_links. Fallback for old items (the 47 imported mails, no RFC id): link by Gmail message id to the assistant account, labelled "Open mail (assistentaccount)" so it is clear it needs that sign-in. Mails inside a forwarded attachment (`eml:<hash>`) get the link of the carrying message if it has an id, else no link.

## Non-goals
- Pushing recurring activities as calendar invites (see open question 2).
- Generic recurrence (rrule, monthly, exceptions per date), editing UI for recurrences.
- Links for non-important items or backfilling RFC ids of the 47 old mails.
- Changing which kinds reach calendars (HC-23).
- Child surnames anywhere in data, UI, or docs.

## Acceptance criteria
1. Given a holiday Date 2026-12-19..2027-01-03, when Kalender shows December, then each day 19..31 has the holiday background (distinct from normal and from weekend/today), and the name appears exactly once for the span in that month view.
2. Given a `study_day` Date, when shown in Kalender or Overzicht, then that day has a tint and name.
3. Given dark mode, when a tinted day renders, then day number and name have contrast >= 4.5:1 (checked by a unit test on the palette tokens, both themes).
4. Given the Overzicht agenda, when a day falls in a holiday, then its row carries the same tint and the span name once.
5. Given the seeded activities, when Kalender shows Saturday 2027-01-09, then "Karate" and "Judo" for the respective kids appear at 09:45-10:45; on 2027-03-06 only Karate appears; 2027-02-27 still shows Judo.
6. Given a Saturday inside a school holiday, when displayed, then the activity still appears (default; see open question 1).
7. Given the Overzicht agenda for the next 7 days, when it contains a Saturday, then both occurrences show in time order with the other items.
8. Given an important Date or Card with a `mail` source link whose RFC Message-ID is stored, when its agenda card, kanban card, inspector, or review item renders, then an "Open mail" anchor exists with href exactly the rfc822msgid search URL (id URL-encoded) and opens in a new tab with rel noopener.
9. Given an item whose source link has only a Gmail message id (old import), when rendered, then the anchor points to the assistant-account link and its label states it is the assistant account.
10. Given an item with no mail source link, or not important, when rendered, then no "Open mail" element exists.
11. Given a triage POST with `rfcMessageId`, when processed, then it is stored with the source link and returned by the items API; given a POST without it, then it still validates (backwards compatible). A malformed RFC id (spaces, `<>` stripped, > 300 chars, non-printable) is rejected or dropped, never injected into a URL.
12. Given the triage prompt fixture, when run, then the mail input includes the RFC Message-ID header value (prompt/runner test).
13. Given a mail-derived URL in text (ADR 0003 T2), when sanitising, then existing URL stripping still holds; the new link is built by the app, never taken from mail text.
14. Given the Taken tab opens (fresh load), when the board renders, then the scope "Alles" is selected and all cards show (Dan, 2026-11-30: default to all tasks; was "Mijn taken" in docs/specs/ipad-kanban-board.md).
15. Given tests for more than one kid, when Toetsen renders, then tests are grouped under a heading per kid (kid name, in the kid's colour) in date order, and a test without a kid sits under "Onbekend kind" with a prompt to pick one (Dan, 2026-11-30: make clear which kid a test is for).

## UX / behaviour notes
- UI is Dutch: "Open mail", "Schoolvakantie", "Studiedag", "Karate", "Judo".
- Tint is a background only; today, weekend, and holiday must be distinguishable; do not rely on colour alone (name label present).
- Link sits unobtrusively on the card footer; keyboard focusable.
- Empty/old data: nothing breaks when a Date has no source link.

## Risks and assumptions
- Riskiest: the Gmail connector can expose the RFC Message-ID header to the triage run. Test first with one real mail (spike inside the slice); if not, item C ships with the fallback only and the rest stands.
- Assumption: sessions last 1 hour (end time unknown). Edial judo last session 2027-02-27 ("tot maart"). Karate has no end date.
- Assumption: Gmail search deep links open in the parent's currently signed-in default account (`/u/0/`); parents with several accounts may land in the wrong one.
- Assumption: holiday import fix lands separately; this slice only renders what is in Dates.

## Effort and sequencing
M overall, three independent slices, build in this order: C spike (risk) then A (S) then B (M) then C UI. Value lane. No dependency except the holiday-import fix for real data in A.

## Open questions
1. Do the Saturday activities continue during school holidays? Recommended: yes (shown always).
2. Should the activities also go to the Family Google calendar as invites? Recommended: no for now (GOAL: calendars hold only fixed points; display in app is enough).
3. Is 1 hour right for the end time, and should Edial's judo end after 2027-02-27? Recommended: 1 hour (09:45-10:45), end 2027-02-27.
