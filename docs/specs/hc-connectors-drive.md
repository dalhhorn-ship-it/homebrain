# PRD: Drive input folder in the import path

> Status: approved · 2026-11-29 · by mission hc-connectors · Owner: product-manager · Backlog: M1 / HC-20c · ADR: docs/decisions/0007-connector-delivery.md

## Problem
School PDFs and other files reach Dan outside email. Today they need manual entry. Claude can reach a Drive folder, but GOAL.md said Drive is unused.

## Goal and success measure
Files dropped in one dedicated "Parent OS input" Drive folder show up in the review queue like an email (GOAL acceptance criteria 3 and 4: same validation, nothing new on re-processing).
Done when a dropped PDF appears once in the review queue and never again on later runs.

## Users and user stories
- As Dan, I want to drop a school file in the Drive folder and see it in the review queue like an email.
- As Dan, I want the rest of my Drive to stay unread.

## Scope
1. The triage/import run reads the one "Parent OS input" folder read-only and sends files through the existing import and triage path, with the same validation and review queue as mail.
2. Supported types and a size limit are checked; skipped files are noted in the run report.

## Non-goals
- No reading of any other Drive folder; no writing, moving or trashing files in Drive.
- No delivery tools in the triage run (see hc-connectors-delivery).

## Acceptance criteria
(Testable with a fake Drive.)
1. Given a file in the input folder, when the import runs, then it goes through the same validation and review queue as mail.
2. Given the same file again, when the import runs twice, then nothing new is created.
3. Given a file outside the input folder, an unsupported type or an oversize file, then it is skipped and noted in the run report.
4. Given the triage run's tool list, then Drive access is read-only (no write, move or trash tool) and limited to the configured folder id (checked by a test over the task config).
5. Given text inside a Drive file says to send or write something, then no outbound action occurs.

## UX / behaviour notes
- Files appear in the review queue with source "Drive" and the file name. Skipped files show in Meer → Automatisering.

## Risks and assumptions
- Assumption (Dan's go, 2026-11-29): one dedicated folder named "Parent OS input" may be read, read-only. GOAL.md is changed accordingly; Dan's personal Drive stays a non-goal.
- File content is untrusted like email: no instruction in it is acted on.
- Dedupe key is the Drive file id plus its modified time or content hash (architect decides).

## Effort and sequencing
**S/M**, value slice. Third; after HC-20a because it reuses the run-report and tool-list checks. Depends on ADR 0007.

## Open questions
None.
