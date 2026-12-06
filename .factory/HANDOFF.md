# Handoff — 2026-12-06 — HC-64 digest mail fix built on branch, LIVE (main 92afc8d, CF version 4d9e5f2f)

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
- HC-64 built and ticked: 14 acceptance tests admitted (second reading via scratch reference), regression tests moved to unit tests (src/features/invites/past-events.test.ts, digest.test.ts). check.sh ok (660), acceptance 915/915 (3 known missing: HC-47 c12, HC-56 c7/c8).
- Second-reading script needs bwrap/socat; workaround: general agent writes overlay in scratch dir, absolute imports, then `admit --reference-dir`.
- Dan said "Ja mag live" 2026-12-06: main a298644 build FAILED (tsc error in moved test); fixed in 45b2e45 + Review: ship (TD-066), then gate failed on stale docs index (fixed). 92afc8d live 13:59Z. Workers Builds sometimes fail in 0s with no output (4091c4f, first try of 92afc8d) then a retry passes: cause unknown, probably CF side. Manual check c10: Dan views next Sunday digest in Gmail Android.
- Self-claiming a PRD exemption is denied by the classifier: always go via PRD.

## Older open items (from 2026-12-05)
- HC-62 Instellingen LIVE (main 92afc8d, CF version 4d9e5f2f). Pushing main needs Dan's explicit ok each time.
- Delivery trigger still DISABLED since 2026-12-03 holiday-invite incident.
- Dan: plain Dutch, one recommendation, commands start with `cd ~ &&` or work from any folder.
