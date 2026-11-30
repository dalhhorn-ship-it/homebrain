# 0014 — Schema (weekly appointments) model

> Status: accepted · Date: 2026-11-30

## Context
HC-28 needs fixed weekly appointments per kid (BSO, karate, judo) with an end date and a Christmas pause, shown in several views (PRD calendar-recurring-maillinks).

## Decision
- Table `schedule_entries` (migration 0019): one weekday (1-7), one kid, either start+end time or a day part, `valid_from`, nullable `valid_until`, `skip_school_holidays`, and `exceptions` as a JSON array of `{from, until}` periods. Exceptions are a JSON column, not a table: they are only ever read and written with their entry.
- Exception periods are either `MM-DD` pairs (repeat every year, may wrap the new year: 24 Dec to 1 Jan) or `YYYY-MM-DD` pairs (one period). Both ends use the same format.
- Occurrences are never stored: the pure function `occurrences(entries, from, to, holidays)` (src/features/schedule/domain/schedule.ts) generates them. `holidays` are inclusive spans, applied only to entries with `skip_school_holidays`.
- Seeds live in the migration. It runs exactly once per database, so no separate idempotent seed job is needed; edits in the app are never overwritten.
- DELETE removes an entry; "ending" is a PUT that sets `valid_until`.
- HC-35 (ADR 0015) adds: `weekGrid()`/`holidaySpans()` (domain/week.ts) for the Schema top tab; migration 0023 seeds School hours (data migration, needs Dan's yes before the live apply); `GET /api/app/schedule` also returns `holidays`, `today`, `kids`. School entries are hidden from Overzicht/Kalender by `HIDE_SCHOOL_IN_AGENDA` (views.ts), pending the user's answer.

## Consequences
Generic recurrence stays out of scope (PRD non-goal). Later slices call `listEntries(db)` plus `occurrences()` for Kalender, Overzicht and Loui's week.
