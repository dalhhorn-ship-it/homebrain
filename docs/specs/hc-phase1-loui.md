# PRD: Loui's week (print) and wall mode

> Status: approved · 2026-11-29 · by mission hc-phase1 · Owner: product-manager · Backlog: M1 HC-14, HC-15

## Problem
Loui (Groep 6B) has no device, so he cannot see what is coming. He needs a paper week and a wall screen he can read himself, without logging in.

## Goal and success measure
Traces to GOAL outcome "For Loui" and criterion 7. Success: after 6 weeks Loui can tell what is coming this week from his page or the wall screen.

## Users and user stories
- As Loui, I want a page with my tests and boxes to tick by pen so I know what to practise.
- As Loui, I want to see what to bring and what happens at school.
- As a parent, I want to print it on A4 in one click.
- As a parent, I want a wall screen showing the next key dates, in whole-family or Loui-only mode.

## Scope
- **Loui's week (HC-14)**: printable A4 (portrait, one page), generated from the same data, Dutch, large readable type, black-and-white friendly. Contains: his tests this week and next (with subject and day), 2-3 practise boxes per test to tick by pen, things to bring (gymtas, zwemspullen, etc.) by day, school events. Excludes parents' cards, owners, run reports, other children's data (Edial).
- **Wall mode (HC-15)**: full-screen page that keeps the screen awake, shows the next 3-5 key dates (large), auto-refreshes, with a setting "Hele gezin" or "Alleen Loui". Needs no login on the device beyond a revocable read-only link (secret token in URL); parents can create and revoke the link in Meer -> Instellingen. Read-only: shows no cards or summaries and cannot change data.

## Non-goals
- Loui logging in, interactivity, or editing; Edial's page; native app or screensaver.
- Showing parent cards, review queue, email text or addresses on either surface.
- Ticking boxes in the app on Loui's behalf (that is in Toetsen, for parents).

## Acceptance criteria
1. Given seeded data (2 tests for Loui, 1 for Edial, parent cards, a study day), when Loui's week is rendered for the current week, then it lists Loui's 2 tests, each with 2-3 empty checkboxes, and contains no Edial test, no parent card, no owner names.
2. Given a "things to bring" Date or note on Thursday, when rendered, then it appears under Thursday.
3. Given a school event this week, when rendered, then it appears with date and time.
4. Given the print stylesheet, when rendered to A4, then it fits on one page for up to 4 tests and 6 events and shows checkboxes as empty squares; with more items it continues on a second page without cutting a test in half.
5. Given a week with nothing planned, when rendered, then it shows "Geen toetsen of afspraken deze week" instead of empty sections.
6. Given a signed-in parent, when "Print Loui's week" is chosen, then the print view opens; a non-signed-in visitor without a valid link gets no access.
7. Given the wall-mode link created in Meer, when opened on a device with no login, then the page shows the next 3-5 key dates (study days, holidays, tests-this-week markers, events) sorted by date, and nothing else.
8. Given the setting "Alleen Loui", when the wall page is loaded, then only Loui's items and family-wide dates appear, no Edial-specific items; given "Hele gezin", both children's items appear.
9. Given the page is open, when a new Date is added in the app, then the wall page shows it within the refresh interval (<= 5 minutes; test with a short injected interval).
10. Given the wall page, when loaded, then it requests that the screen stay awake (wake lock) and degrades gracefully, still readable, if the browser does not support it.
11. Given a revoked link, when opened, then the response is an access refusal and no data; given a wrong token, the same.
12. Given the wall page and any write request with a link token, when sent, then it is rejected (read-only).
13. Given the wall page source, when inspected, then it contains no email addresses, card owners or summary text.
14. Given a viewport of 1024x768 and 1920x1080, when the wall page loads, then the text of the first date is at least 32px and no scrolling is required for 5 dates.

## UX / behaviour notes
- Tone and wording are child-friendly Dutch, short words. Big day names.
- Wall page shows the date and time of last refresh small in a corner and an "offline" hint if refresh fails (keeps the last data).
- Link tokens are long and random; shown once at creation.

## Risks and assumptions
- Assumption: the "things to bring" content comes from Dates/notes tagged "meenemen" created by triage or + Plan; if triage cannot detect it, parents add it by hand.
- Assumption: wall mode device is unknown (open question in GOAL); both modes are built, whole family is default.
- Riskiest: a read-only link in a public URL leaks child data if shared; mitigated by revocation, no names beyond first names, no parent info, token rotation.
- Assumption: wake lock support on the target tablet is best effort.

## Effort and sequencing
S + S. Depends on HC-9 (data views, settings). Slices: print view; read-only token link; wall page and refresh.

## Open questions
Which tablet and where (kitchen or Loui's room): decided by Dan later; both settings exist.
