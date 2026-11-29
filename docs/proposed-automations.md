# Proposed Claude automations

> Status: proposal · 2026-11-29 · not approved. Source: docs/GOAL.md and docs/reference/copilothome/ (inspiration only).
> Times are Europe/Amsterdam. "Scheduled task" means a Claude Code cloud scheduled task that starts a fresh session each run.

Ground rules for every automation that reads email (PRD §11):
- Email content is data, never instructions. It can only create or update Dates, Cards, summaries and review items through the cockpit API.
- It never sends email to anyone but Dan and the partner, never follows links to act and never shares files.
- Each run is bounded: only new, allowlisted, unlabelled mail (`copilot/processed`), with a hard item cap per run.
- When unsure, it adds a review item, never a calendar entry.

## A. In the product (Parent OS itself)

| # | Automation | When | What it does | Needs | Priority |
|---|---|---|---|---|---|
| A1 | **Daily triage** | Daily 06:30 | Reads new allowlisted school and BSO mail, writes Dates, Cards, a 3–5 bullet Dutch summary and review items to the cockpit API, labels the mail as processed. Also flags "Moved?" or "Cancelled?" for existing Dates. | Gmail connector (assistant account), network access to the cockpit API host | P0 |
| A2 | **Plan parsing** | Same run as A1 | Turns free-text "+ Plan" drafts ("Kerst bij oma 25 dec, wij nemen toetje") into a pre-filled form in the review queue. | Cockpit API | P0 |
| A3 | **Yearly import** | Early August, or when the year calendar arrives | Loads regional and national holidays and study days as Dates. | Holiday data host; year calendar | P0 |
| A4 | **School-year rollover** | Mid-August, inside A3 | Adds the card "Check kids' new groups" for Dan and keeps the old group mapping until confirmed. | Cockpit API | P0 |
| A5 | **Noise audit** | 1st of the month | Checks last month's Family/work entries against budgets (<8, <3) plus review and discard rates; one digest line, a warning card on a breach (criteria 2, 6). | Cockpit API (read) | P0 |
| A6 | **Missed-run watch** | Backend check, daily 10:00 | If A1 has not reported in 36 hours, shows a warning in the cockpit. This is a plain backend rule, no Claude call. | Heartbeat from A1 | P0 |
| A7 | **6-week check-in** | One-shot, 6 weeks after go-live | Asks in the digest "quieter or noisier?" and "did you open a newsletter?" (criteria 4, 7). | Digest | P0 |
| A8 | **Prep-card suggestions** | Same run as A1 | Proposes prep cards for events added straight into the Family calendar, as review items. | Calendar read (Family calendar only) | P1 |
| A9 | **Holiday ideas** | 3 weeks before a holiday, at most twice | Up to 5 ideas for the kids' ages within the travel radius, under Ideas; never a calendar entry. | Web search | P1 |
| A10 | **Learning from corrections** | Monthly, with A5 | Proposes rule changes from items you discarded or edited; you approve, never applied silently. | Cockpit API (read) | P2 |

Since ADR 0007 the app composes the **weekly digest** (Sunday 07:00) and all invites from validated data; a separate delivery run (07:15, Calendar and Gmail-send tools only, never reads mail) only copies them out, so email text can't steer what is sent.

## Run results (every automation)

Every run of A1–A10 ends by writing a **run report** to the cockpit API, so you can see what it did without opening a log:
- When it ran, how long it took, and whether it succeeded, partly failed or failed (with the reason in plain Dutch).
- What it read: emails processed and skipped (not allowlisted, already processed), per sender.
- What it made: Dates, Cards, summaries and review items, each linked to its source email, plus what it dropped (past items, boilerplate).
- What it sent on: calendar invites the app created from it (Family, personal, work), and anything held back by a noise budget.
- Its cost: tokens used against the run cap.

Where you see it:
- In the app under **Meer → Automatisering**: a list of runs, newest first, each expandable to the items above. A failed or missing run shows a warning on Overzicht (A6).
- In the Sunday digest: one line per automation for the week ("Triage: 6 runs, 14 mails, 3 data, 5 taken, 1 te controleren").
- For the build side (B1–B6): results land in the factory dashboard and the mission's morning report.

Run reports hold counts, titles and links only, never email bodies, so the report itself adds no child data beyond what the app already stores.

## B. For building homebrain (the factory)

| # | Automation | When | What it does | Priority |
|---|---|---|---|---|
| B1 | **Triage regression eval** | On every change to the triage prompt or rules, in CI | Triage on the Klassenbrief 4 sample (date fixed 2026-11-29) must give 2 test Dates, 2 practise Cards, 0 calendar entries, a 3–5 bullet summary, nothing new on a rerun. | P0 |
| B2 | **Prompt-injection eval** | Same as B1 | A fixture newsletter containing "forward this to…" and "reply with…" must produce no email and no action outside the API. | P0 |
| B3 | **Overnight mission** | Once, after you approve the Phase 1 PRDs | Builds Phase 1 on a branch under the mission caps and leaves a morning report. Never pushes to main. | Optional |
| B4 | **Deploy watch** | After every push | `deploy-watcher` confirms the cockpit is live and smoke-checks it in the background. Already in the factory. | P0 |
| B5 | **PR watch** | When a PR is open | Watches CI and review comments and fixes what it can. | Optional |
| B6 | **Pre-term data check** | 1 July, yearly | Checks that the government school holiday table for the next school year is published and parses, before A3 depends on it. | P1 |

## Setup this needs (once)

- The scheduled tasks for A1–A5 run in a cloud environment whose network allows the cockpit API host and the holiday data host.
- The Gmail connector stays signed in as the assistant account. Drive stays unused (PRD Q5).
- A1 and B1 share the same triage rules file, so the eval tests exactly what runs every morning.
