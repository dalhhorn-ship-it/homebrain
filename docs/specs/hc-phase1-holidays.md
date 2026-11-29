# PRD: Yearly import of holidays and school calendar

> Status: approved · 2026-11-29 · by mission hc-phase1 · Owner: product-manager · Backlog: M1 HC-5

## Problem
Study days and school holidays are the top cause of surprise ("no surprise study days"). They are published once a year, so they should arrive as Dates without waiting for a newsletter. Today they are discovered late or by email. Newsletters later repeat some of the same dates, which must not create duplicates.

## Goal and success measure
Traces to GOAL outcome "reads ... the school year calendar, school holidays (region north) and national holidays" and acceptance criterion 1 (zero study days or holidays discovered with under 2 days' notice). Success: all holidays and study days for 2026-27 and 2027-28 exist as Dates with correct visibility; re-running the import changes nothing; a newsletter study day merges with the imported one.

## Users and user stories
- As a parent, I want school holidays and national holidays in the app so that I can plan childcare and leave weeks ahead.
- As Dan, I want study days and school holidays to be eligible for my work calendar (free) so my team sees when I am off.
- As a parent, I want no duplicate entries when the newsletter repeats a known date.

## Scope
- **School holidays, region noord**, school years 2026-27 and 2027-28 (herfst, kerst, voorjaar, mei, zomer), each as a multi-day all-day Date, kind `holiday`, visibility `work` (free in work calendars).
- **National holidays** (Nieuwjaarsdag, Goede Vrijdag, Eerste/Tweede Paasdag, Koningsdag, Bevrijdingsdag where relevant, Hemelvaart, Eerste/Tweede Pinksterdag, Eerste/Tweede Kerstdag) for 2026 through 2028, kind `holiday`, visibility `family`.
- **School year calendar import**: study days (studiedagen/margedagen) and other school closing days from a school year calendar source file (stand-in: a fixture file in a simple structured format; real source is the school's published calendar). Each becomes a Date, kind `study day`, visibility `work`, child set to the affected group's child where the source names a group, otherwise both kids.
- Reference holiday data lives in a reviewed, versioned data file in the repo (public dates only, no personal data) with the source and retrieval date noted; the import reads from it.
- **Idempotent**: imports use the de-dup key from the data foundation; re-running updates and never duplicates.
- **De-dup with newsletter dates**: a Date from triage matching an imported key merges source links; a newsletter date that differs (e.g. changed closing day) is not merged and goes to the review queue as a change.
- Import writes a Run report (read, created, updated, skipped, errors).

## Non-goals
- Other regions (midden, zuid); years beyond 2027-28 (next yearly rollover adds them).
- Live scraping of rijksoverheid.nl or school sites (needs network and accounts; data file is updated by hand each year).
- Creating calendar invites (HC-11/12).
- Birthdays, family events, tests.

## Acceptance criteria
1. Given the holiday data file, when the import runs on an empty store, then Dates exist for every region-noord school holiday of 2026-27 and 2027-28, each all-day, with start and end matching the file, kind `holiday`, visibility `work`.
2. Given the Christmas holiday 2026-27 in the file (starting Sat 19 Dec 2026), when imported, then a Date starts 2026-12-19 and its end covers the last day listed in the file, in Europe/Amsterdam with no day shift.
3. Given the national holiday list, when imported, then Koningsdag 2027, Hemelvaart 2027 and Tweede Kerstdag 2026 exist with visibility `family`, and no region-specific holiday is marked national.
4. Given a school year calendar fixture with a study day on 17 Nov 2026 for "Groep 6B", when imported, then a Date of kind `study day` exists for that day with child Loui and visibility `work`.
5. Given a study day entry naming no group, when imported, then the Date applies to both kids.
6. Given an import has run, when it runs again with the same files, then the Date count is unchanged, no row is duplicated, and the Run report shows 0 created.
7. Given a file entry whose date changed since the last import, when re-imported, then the existing Date is updated (not duplicated) and the Run report lists it under updated.
8. Given an imported study day on 17 Nov 2026, when triage later creates a Date of the same kind, child and day from a newsletter, then one Date remains with two source links.
9. Given an imported closing day on 5 Mar and a newsletter stating a closing day on 6 Mar with the same title, when triaged, then both are kept and a review item flags the possible change.
10. Given a malformed row in the fixture (bad date), when imported, then the other rows still import, the bad row is skipped, and the Run report lists the error with the row reference.
11. Given the data file, when validated, then every holiday has start <= end, holidays within one school year do not overlap, and each year has the expected five school holiday periods (summer of 2026-27 belongs to that school year).
12. Given the imported data, when read via the storage layer, then no Date carries an email body or personal data.

## UX / behaviour notes
- Titles in Dutch (e.g. "Kerstvakantie", "Studiedag Groep 6B").
- Multi-day holidays are single Dates with a range, not one per day.
- Dates are created with status `confirmed` (trusted public source) unless a row is ambiguous, then `proposed` with a review item.

## Risks and assumptions
- Riskiest: wrong holiday dates in the data file (a silent error defeats the goal). Mitigation: source URL and retrieval date recorded in the file, validation test (AC 11), and a review item for Dan to eyeball the list once; the dates are published by the government so the file is checked against it when built (parked with a note if the source cannot be reached from the sandbox).
- Assumption: the school's calendar arrives as a file Dan provides; until then the fixture is a synthetic, anonymised example. Real file content is not committed if it contains child data.
- Assumption: region noord covers the family's municipality; confirm with Dan.
- Assumption: study days are `work` visibility per GOAL (work calendars get study days and school holidays as free); the later invite slices decide actual sending.
- Assumption: Bevrijdingsdag is included as a Date but is not treated as a school-free day unless the file says so.
- Assumption: Dates for 2027-28 are marked `confirmed` only if published in the source; otherwise `proposed`.

## Effort and sequencing
Size M. Depends on HC-3 (Dates, de-dup key, Run reports). Value lane. Slices: (1) holiday and national holiday data file + validation + import, (2) school year calendar import with groups, (3) merge/change behaviour with newsletter dates (finished fully once HC-6 exists; tested now with a stand-in Date writer).

## Open questions
None blocking. To confirm with Dan later: region noord is correct for the municipality, and where the school year calendar file comes from.
