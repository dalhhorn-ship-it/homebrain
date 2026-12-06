# Handoff — 2026-12-06 — HC-64 digest mail fix, PRD approved, acceptance tests being written

## Task
Dan (screenshot of Sunday digest in Gmail Android): "Fix ui ux" + "nooit reminders sturen voor events met deadlines in het verleden".
PRD docs/specs/digest-mail-fix-past-deadlines.md approved 2026-12-06 ("Ok", both open questions on recommendations). Backlog HC-64 [~].

## Scope (see PRD)
1. digest-html.ts: all styles inline; <style> keeps only dark-mode @media. Cause of bug: Gmail app strips head <style> (chips/padding/uppercase gone).
2. digest.ts buildDigest: open cards due < slotDate (Sunday) out of Taken/Nog open (html, text, preheader). No due / due >= Sunday stay.
3. invites publisher.ts: no event.create/update for events ended in the past (all-day: day < today Amsterdam); past items stay wanted (no cancel because past); cancel of a past event not sent, row marked 'cancelled' locally.
4. Test Dates only under Toetsen, not under Komende week.

## State
- Branch ccr-785eb936-sgal3y (contains HC-62 commits from claude/focused-carson-21g3rg + PRD commits). Pushed.
- test-writer writing tests/acceptance/digest-mail-fix-past-deadlines/; then second reading + `python3 scripts/acceptance.py admit digest-mail-fix-past-deadlines --reference-dir DIR`, then build.
- Self-claiming a PRD exemption is denied by the classifier: always go via PRD.

## Older open items (from 2026-12-05)
- HC-62 Instellingen waits for Dan's ok to go to main. Pushing main needs Dan's explicit ok each time.
- Delivery trigger still DISABLED since 2026-12-03 holiday-invite incident.
- Dan: plain Dutch, one recommendation, commands start with `cd ~ &&` or work from any folder.
