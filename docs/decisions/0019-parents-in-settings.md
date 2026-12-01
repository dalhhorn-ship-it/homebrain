# 0019 - Delivery-facing parents live in Settings (D1), sign-in stays in env

> Status: accepted · Date: 2026-12-01 · PRD: docs/specs/parents-in-settings-and-holiday-kids.md (HC-46) · Builds on: 0017 (settings audit), 0007 (outbox, allowlist)

## Context
`PARENTS` (env) fed sign-in, digest and weekmail recipients and invite attendees. Fixing a wrong address needed a secret edit and a redeploy, and a placeholder partner address once became a real attendee. The publisher also refused to run with fewer than two parents.

## Options
1. Keep env only, add a checklist step. Does not remove the redeploy or the single-parent limit.
2. Move everything, including sign-in, to D1. A wrong write in the app could lock everyone out or let a stranger in.
3. **Split:** recipients and attendees in D1 (Settings), sign-in allowlist stays in env / Cloudflare Access.

## Decision
Option 3.
- Table `parents` (migration 0028): owner (key, only "Dan" or "Partner"), email, active. At most 2 rows, emails unique case-insensitively, at least one active.
- `src/core/parents.ts` is the one reader. It seeds the table once from env `PARENTS` when it has no rows; after that env is never read for these rows. A table that cannot be read, or no rows and no valid `PARENTS`, throws `ParentsUnavailable`: digest, weekmail and invites queue nothing and report an error (fail closed). "No active parent" is not an error: nothing is sent.
- Reading: digest to all active parents; weekmail to the active parent "Dan"; invite attendees (and cancel re-check, TD-027) = active parents. One active parent is fine.
- Claim time (`POST /outbox/claim`): each served item is re-checked against active parents. A disabled attendee is dropped and the stored payload rewritten (so the ack echo matches); a `mail.send` to a disabled parent is set to `superseded` with code `parent_inactive` and not served. Unreadable settings: claim serves nothing.
- API `GET/PUT /api/app/settings/parents`; every change plus its `settings_audit` row (action `parent`, row = owner, channel = field, new columns `old_text`/`new_text`) in one batch. The channel matrix log ignores `parent` rows.
- Sign-in is untouched. A parent in Settings who is not on the allowlist can receive mail, not sign in.
- `automation/delivery/config.json` `recipients` stays as a second allowlist outside D1 (defence in depth); both lists must contain every active parent.

## Consequences
- `PARENTS` now governs sign-in and the one-time seed only.
- Dan reviews the seeded rows after the first deploy; placeholders are not special-cased.
- Mail already waiting when a parent is switched off is cancelled, not delayed (a digest for that week is not resent when switched back on).
- Live D1 needs migration 0028 (owner's yes, DEPLOY-CHECKLIST).
