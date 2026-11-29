# PRD: Real school calendar (Ter Cleeff 2026-27)

> Status: approved · 2026-11-29 · by mission hc-phase1b · Owner: product-manager · Backlog: M1 HC-5b

## Problem
The holiday data file holds region-noord government dates. The school (Obs Ter Cleeff, Haarlem) publishes its own 2026-27 dates, which differ for herfst, voorjaar and zomer, and lists 7 study days. Wrong dates defeat "no surprise study days". Dan supplied the school's list.

## Goal and success measure
Traces to GOAL outcome "reads the school year calendar, school holidays and national holidays" and criterion 1. Success: 2026-27 Dates equal the school's list, all 7 study days exist, re-import changes nothing further. Rides on the approved behaviour of docs/specs/hc-phase1-holidays.md (kinds, visibility, idempotence, Run report); this PRD changes data and wiring only.

## Users and user stories
- As a parent, I want the school's real holiday dates so I book leave on the right weeks.
- As Dan, I want the 7 study days as work-free Dates.
- As a parent, I want a moved holiday to update the existing Date, not appear twice.

## Scope
- `data/holidays/holidays.json`, 2026-27 rows set to the school's dates: Herfstvakantie 2026-10-10..2026-10-18, Voorjaarsvakantie 2027-02-19..2027-02-28, Zomervakantie 2027-07-10..2027-08-22. Kerst 2026-12-19..2027-01-03 and Mei 2027-04-24..2027-05-09 already match; 2027 national holidays match and stay.
- Update the file `note` to say what was checked (school list vs file, source https://www.tercleeff.nl/praktische-informatie/, retrieved 2026-11-29). 2027-28 stays unverified (`verified` false).
- New `data/holidays/school-calendar.json`: fields `source`, `retrieved`, `schoolYear` ("2026-27") and 7 rows `{id:"2026-27:studiedag:<date>", date}` for 2026-09-16, 2026-11-17, 2027-01-04, 2027-02-18, 2027-03-30, 2027-04-23, 2027-06-11. No group, so both kids.
- `src/features/holidays/server.ts` holiday-import job also runs `importSchoolCalendar` over this file: one Run report, counts summed.

## Non-goals
- School hours (08.30-14.30, Wednesday 08.30-12.30).
- Verifying or changing 2027-28; other schools or regions; live scraping.
- Changes to invite or digest behaviour.

## Acceptance criteria
1. Given the updated file and an empty store, when the import runs, then Herfst, Voorjaar and Zomer 2026-27 Dates start and end exactly on the school's dates, all-day, kind `holiday`, visibility `work`, no day shift in Europe/Amsterdam.
2. Given the file, when imported, then Kerst 2026-12-19..2027-01-03 and Mei 2027-04-24..2027-05-09 are unchanged.
3. Given the school calendar file, when imported, then exactly 7 `study day` Dates exist on the listed dates, visibility `work`, applying to both kids.
4. Given a store imported with the old (government) dates, when the new file is imported, then the three moved holidays are updated in place, none duplicated, and the Run report lists them as updated.
5. Given the import ran, when it runs again, then 0 created, 0 updated.
6. Given the job runs, when it finishes, then a single Run report exists whose read/created/updated/skipped/error counts are the sum of the holiday and school-calendar parts.
7. Given a bad row in school-calendar.json, when imported, then other rows import and the error is listed with its row id.
8. Given the data files, when validated, then the existing validation (start <= end, no overlap, five periods per year) passes, no study day falls inside a holiday period, and 2027-28 rows still have `verified` false.
9. Given the files, when searched, then they contain no child name or personal data.

## Risks and assumptions
- Riskiest: a typo in the hand-copied dates. Mitigation: validation tests assert the exact dates above (AC 1-3).
- Assumption: the school's list overrides region-noord government dates for the family's Dates (the school is what matters).
- Assumption: stable ids `2026-27:studiedag:<date>` are the de-dup keys; a moved study day is a new id plus a review item (a stale one is not auto-deleted).
- Assumption: Kerst/Mei equality and 2027 national holidays were verified by Dan/PM against the list, not re-fetched from the site (sandbox may lack network).
- Assumption: study days are not checked for collisions with Dates already created from newsletters beyond the existing merge rule.
- Assumption: existing de-dup refs for holidays remain stable when dates change (update, not duplicate), as in the approved holidays PRD.

## Size
S. One data edit, one new data file, one job wiring. Depends on HC-5.

## Open questions
None blocking. 2027-28 school dates will be added when the school publishes them.
