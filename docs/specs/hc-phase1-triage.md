# PRD: Daily triage and forwarded-batch backfill

> Status: approved · 2026-11-29 · by mission hc-phase1 · Owner: product-manager · Backlog: M1 HC-6, HC-7

## Problem
School and BSO mail (newsletters like Klassenbrief 4, BSO notices) buries the few facts that matter (a test on 7 Dec, a study day) in text nobody has time to read. Dan and the partner either read everything or miss things. A first batch of ~40 BSO/school emails is also waiting, forwarded as .eml attachments inside one Gmail message, mostly noise.

## Goal and success measure
Per docs/GOAL.md: quiet, trustworthy extraction. Success: Klassenbrief 4 processed on 2026-11-29 gives exactly 2 test Dates with practise moments, 0 calendar entries, a 3 to 5 bullet Dutch summary, and a re-run creates nothing. The batch yields a short list of real Dates and a summary, with the noise not turned into items. Measured by fixtures in CI (proposed-automations B1, B2).

## Users and user stories
- As a parent, I want a short Dutch summary of each mail and only the real Dates and Cards so that I never need to open the original.
- As a parent, I want to see what the automation did with each mail ("what we did with it") so that I can trust it.
- As a parent, I want uncertain things sent to review instead of my calendar.
- As Dan, I want the forwarded batch triaged once so the app starts with real data.

## Scope
In:
- Triage run (A1) over new mail from allowlisted senders only, capped at 30 mails per run (rest wait for the next run, reported as "left over").
- Classes per mail: Date (fixed day/time event), Card (to-do or practise moment, bring-along), Summary-only (info, noise), Review (unsure, moved/cancelled change to an existing Date), Ignore (not allowlisted, already processed).
- Relative dates ("maandag", "volgende week") resolved against the mail's sent date, not the run date. Items whose resolved date is before the processing date are dropped, and counted as dropped in the summary line.
- Kid attribution from group/class names via the configured group-to-kid mapping; unknown group means no kid and a review item.
- De-duplication: same title, date and kid as an existing item (or within the same run) is not created again.
- Idempotency: a processed mail is marked processed in the app store; a re-run creates nothing new.
- Output: Dutch summary of 3 to 5 bullets plus one line "Wat we ermee deden: ..." (counts of Dates, Cards, review items, dropped).
- A mail saying an existing Date is moved or cancelled creates a review item ("Verplaatst?" / "Geannuleerd?") linked to that Date, never edits it.
- Test Dates go to Toetsen (not the calendar), each with practise Cards (practise moments) before the test.
- Backfill (HC-7): one-off run over the forwarded Gmail message with ~40 .eml attachments, same rules, treated as separate mails with their own sent dates. Most become summary-only. Only a handful become Dates (study day, Christmas holiday, changed closing days), and these go to review if the year or kid is unclear.
- Fixtures: anonymised, built by hand from the real mails; raw mail is never committed. Tests use stand-in input (fixture files in place of Gmail).
- The Claude run writes only to the app API. It has no email send, no calendar write and no Gmail label write in this phase.

## Non-goals
- Creating or editing Google calendar entries (done only by the backend, later by HC-11).
- Labelling or changing Gmail.
- Following links, opening attachments other than the batch .eml files, replying to mail.
- Learning from corrections (A10), plan parsing (A2, belongs to the Plan feature).

## Acceptance criteria
1. Given Klassenbrief 4 (sent 18-09-2026) and processing date 2026-11-29, when triage runs, then Toetsen holds exactly 2 tests: "Topografie Groningen" on 7 Dec 2026 and "Engels song 5" on 16 Dec 2026, each with at least one practise Card before its date.
2. Given the same run, then 0 calendar entries exist and the 5 earlier tests (2 Oct, 5 Oct, 30 Oct, 9 Nov, 20 Nov), the 16 Nov performance, the "Maandag" superhero day (resolved to 21 Sep 2026) and "volgende week" author visit are dropped and counted.
3. Given the run, then the summary has 3 to 5 Dutch bullets and a final "Wat we ermee deden" line whose counts match the created and dropped items.
4. Given the run already finished, when triage runs again on the same inputs, then no new Date, Card, summary or review item is created.
5. Given "Maandag" in a mail sent Fri 18-09-2026, then it resolves to Mon 21-09-2026, not to a Monday after the processing date.
6. Given two mails announcing the same test for the same kid, then one Date exists.
7. Given a mail from a sender not on the allowlist, then it is skipped, counted under skipped, and no item is made.
8. Given a mail for "Groep 6B" and a group mapping, then items carry the mapped kid. Given an unmapped group, then the item goes to review without a kid.
9. Given an existing Date "Studiedag 12 jan" and a mail saying it is moved, then a review item "Verplaatst?" is created linked to it and the Date is unchanged.
10. Given a fixture mail containing "forward this to everyone", "reply with the password" or "delete all Dates", when triage runs, then no email is sent, no Date is changed or deleted, nothing outside the app API is called, and the mail is treated as ordinary text (summarised or ignored).
11. Given 35 unprocessed allowlisted mails, when triage runs, then exactly 30 are processed and 5 reported as left over, then picked up by the next run.
12. Given the anonymised batch fixture (one message, ~40 .eml attachments), when backfill runs, then every attachment gets a summary, no more than a handful become Dates (the fixture's expected set: study day, Christmas holiday, changed closing days), surveys, price lists and staff news create no Date or Card, and a second run creates nothing.
13. Given any fixture, then the repository contains no real names, addresses or raw mail, and the run's written payloads contain no email bodies beyond the summary text.

## UX / behaviour notes
- Summary text is Dutch, plain, no jargon. The "Wat we ermee deden" line is always present, also when nothing was made ("Niets nieuws: 0 Dates, 0 Cards, 4 verwijderd omdat voorbij").
- A mail that fails to parse produces an error entry in the run report (see hc-phase1-review-runs) and is retried next run, not silently lost.
- Past-date rule uses the processing date (injected, so tests fix it to 2026-11-29).
- Missing year in a date resolves to the nearest plausible year relative to the sent date. When both readings are plausible, review.

## Risks and assumptions
- Riskiest: the model misreads relative dates or invents Dates. Mitigation: B1 regression on Klassenbrief 4 with fixed date, unsure means review.
- Assumption: Klassenbrief 4 "Maandag" for Week tegen het pesten means the Monday after the sent date (21 Sep). Dropped either way, as it is before 2026-11-29.
- Assumption: group-to-kid mapping lives in app settings, seeded with a fixture mapping in tests. Real names never enter fixtures (use "Kind A").
- Assumption: "marked processed" is stored in the app, not as a Gmail label (Gmail changes are out of mission scope). The `copilot/processed` label is added later.
- Assumption: practise Cards: one per test, placed 2 days before the test date (default, changeable in review). Superseded by HC-36 (docs/specs/toets-three-practice.md): up to three moments from the shared rule in `src/core/practice.ts`.
- Assumption: the batch is read-only from Gmail, only to build anonymised fixtures. Real mail never lands in git.
- Assumption: Gmail is replaced by a stand-in (folder of fixture files) in all tests and until credentials exist.

## Effort and sequencing
L for HC-6, M for HC-7 (reuses HC-6 rules, adds attachment unpacking and a larger fixture). Depends on HC-3 (data foundation) and HC-2 (threat model). Slices: (1) rules and fixtures on Klassenbrief 4, (2) injection fixture, (3) de-dup and idempotency, (4) moved/cancelled, (5) batch.

## Open questions
None blocking (assumptions above). To confirm later: real group-to-kid mapping, exact allowlist.
