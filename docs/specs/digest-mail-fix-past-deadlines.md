# PRD: Digest mail fix: inline styles and no past deadlines

> Status: approved · 2026-12-06 · by user in chat ("Ok", both open questions on the recommended defaults) · Owner: product-manager · Backlog: HC-64

## Problem
Dan's Sunday digest ("Parent OS, Week van 7 december 2026") renders broken in the Gmail Android app (dark mode). Date chips, uppercase card titles, row padding and kid labels are gone, text runs together ("ma 7/12Topografie...", "vr 11/12Winterberg") and text touches the card border. Cause: row/chip/title styles live in a `<head><style>` block (classes .r .ct .rn .ch .kt .a .c-* .k-*), which Gmail app (non-Gmail/IMAP accounts) and some other clients strip. The approved PRD docs/specs/digest-email-design.md (HC-30) already requires inline styles. Second, the mail lists "Nog open" cards with deadlines already past ("voor 3 december 2026" in a mail for the week of 7 December), and nagging about the past is useless. Third, calendar invites could be created or updated, notifying attendees, for events that already ended.

## Goal and success measure
Parent-facing mails are readable in any client and never nag about the past (docs/GOAL.md: trustworthy, low-noise parent digest). Success: Dan's next Sunday digest looks right in Gmail Android and shows no past-due items; no invite is sent for an ended event.

## Users and user stories
- As a parent, I want the digest to look the same in Gmail Android as in other clients so that I can scan it.
- As a parent, I want no reminders about deadlines that have passed so that the mail only shows what I can still act on.
- As an invite attendee, I want no calendar notifications about events that are over.

## Scope
1. **Inline styles** (digest-html.ts): every layout and colour style (row padding, chip background, margin and spacing, title styling, kid label, card padding, brand-colour links) goes inline on the element. The `<style>` block keeps only the dark-mode prefers-color-scheme overrides. Without any `<style>`, there is real space between chip and title even if the chip background is lost. Reference pattern: my-week weekmail.ts (already fully inline).
2. **Past deadlines** (buildDigest in digest.ts): an open card with a due date before the digest's send day (the Sunday) is omitted from Taken and Nog open, in html and text, and is not used for the preheader. Cards with no due date stay. Due on the Sunday or later stays. The app keeps showing overdue cards with the existing "te laat"/"Verlopen" marking, unchanged.
3. **Invites** (publisher.ts, targets.ts): never create or update an invite for an event whose end is already in the past (all-day: the day is before today, Europe/Amsterdam). Such items stay "wanted", so nothing already sent is cancelled just because it became past. Existing sent rows stay as they are. Cancelling a past event is not sent either: mark it cancelled locally only (see decision below).

4. **No duplicate test** (buildDigest): a Date of kind test is listed under Toetsen only, not also under Komende week (html and text). The preheader may still use it.

Unchanged: sections, order, news cap, Automatiseringen footer, subject, safety rules (ADR 0003, PROMPT.md rule 9).

## Decision (recommended default)
Cancelling an invite for an event that is over: do not send the cancellation (no notification about something finished); record it as cancelled locally only. Alternative: send the cancel anyway so attendee calendars are tidied. Listed as open question 1.

## Non-goals
- Headline quality of Schoolnieuws items such as "Niets voor ons.".
- Automatiseringen footer wording.
- Changing how overdue cards appear in the app.
- Redesign of the digest beyond making the existing design survive style-stripping.

## Acceptance criteria (vitest unless noted)
1. Given the digest html with the `<style>` block removed, when inspected, then each row has inline padding, each chip has an inline background and a margin or gap separating it from the title, each card has inline padding, and links have the brand colour inline.
2. Given the html, when the `<style>` block is inspected, then it contains only prefers-color-scheme (dark-mode) rules.
3. Given an open card due before the Sunday send day, when buildDigest runs, then it is absent from html and text (Taken and Nog open) and from the preheader.
4. Given open cards due on the Sunday, after it, and with no due date, when buildDigest runs, then all three are present.
5. Given a Date whose end is in the past (all-day: before today, Amsterdam), when the publisher runs, then it enqueues no event.create or event.update.
6. Given an invite already sent for an event that has since become past, when the publisher runs, then it does not cancel it and the row is unchanged.
7. Given a wanted cancel for a past event, when the publisher runs, then no cancel is sent and the row is marked cancelled locally.
8. Future and ongoing events still get create/update/cancel as before (regression).
9. Given a test Date in the coming week, when buildDigest runs, then it appears under Toetsen and not under Komende week, in html and text; other kinds still appear under Komende week.
10. Manual: Dan checks the next Sunday digest in Gmail Android (dark mode): chips, spacing and card padding visible, no past-due items.

## UX / behaviour notes
- "Today" and the send day are evaluated in Europe/Amsterdam.
- If omitting past-due cards empties Taken or Nog open, the existing empty-state behaviour applies.
- Past deadlines are hidden only in the mail; nothing is deleted or closed.

## Risks and assumptions
- Riskiest: inline styles alone may still render oddly in some client. Mitigated by testing html without `<style>` and Dan's manual check on the real device.
- Assumption: the digest's send day is the Sunday of the mail, so "before the Sunday" equals "before send day".
- Assumption: an event that ended earlier today counts as past (end before now); all-day events are past only from the next day.

## Effort and sequencing
S overall (three small changes in digest-html.ts, digest.ts, publisher.ts/targets.ts). Value lane. Order: inline styles and past-deadline filter first (visible in the next digest), invite guard in the same slice.

## Open questions (resolved 2026-12-06, Dan: "Ok" on the recommendations)
1. Past-event cancel: local-only, no cancellation sent.
2. Duplicate test: keep the Toetsen section, drop tests from Komende week (scope item 4, criterion 10).
