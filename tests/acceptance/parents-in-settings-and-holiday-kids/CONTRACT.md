# Public contract for HC-46 / HC-47 acceptance tests (slug parents-in-settings-and-holiday-kids)

The PRD names no route or shape. This is the smallest contract consistent with the HC-38 settings API (ADR 0017). The tests
speak to it only through `helpers.ts` (adapters at the bottom). Change it here and there together.

## Parents settings (HC-46)
App zone (signed-in parent, 401 when signed out), beside `/api/app/settings/channels`:

- `GET /api/app/settings/parents` -> 200
  `{ parents: [{ owner: string, email: string, active: boolean }], audit: [{ at, by, action, parent, field, old, new }] }`
  - `owner` is the row key ("Dan", "Partner"); at most 2 rows.
  - The first read seeds the rows once from env `PARENTS` (`[{email, owner}]`), all `active: true`, when the table has no rows
    and `PARENTS` is valid. Once rows exist, env `PARENTS` is never read for them again. Jobs (digest, weekmail, invites)
    seed the same way if they run first.
  - `audit`: newest first, max 20; entry = `{ at: ISO time of the change, by: owner of the acting parent, action: "parent",
    parent: owner of the changed row, field: "email" | "active", old, new }` (`email`: strings; `active`: booleans).
- `PUT /api/app/settings/parents` body `{ owner, email?, active? }` -> 200 with the same shape as GET.
  - `owner` must be an existing row, or a new owner while fewer than 2 rows exist; a third parent -> 400.
  - 400 with `{ message }` (non-empty Dutch text containing one of: "e-mail", "ongeldig", "ouder", "dubbel", "gebruik")
    for: email empty, without `@`, with whitespace; email equal (case-insensitive, trimmed) to the other parent's; a change that
    would leave no active parent. A rejected request changes nothing and writes no audit entry.
  - The change and its `settings_audit` row are written in one batch (not observable beyond the audit list).
  - A no-op (same value) answers 200 and writes no audit entry.
- Storage (only for the fail-closed test A8): D1 table `parents` (owner, email, active, ...). Dropping it makes the settings
  list unreadable; digest, weekmail and invite jobs then queue nothing and report an error (throw or `log.error`).
- Reading: digest recipients = all active parents; weekmail = the active parent with owner Dan; invite attendees = active
  parents (a single active parent is fine). Outbox claim re-checks active parents: disabled attendee dropped from the claimed
  payload (item kept), `mail.send` to a disabled parent is not returned by claim.
- Sign-in is unchanged: still the env `PARENTS`/Access allowlist.
- `automation/delivery/config.json` `recipients` stays; `automation/delivery/PROMPT.md` keeps the "send only to an address
  in `config.json` `recipients`" rule.

## Holiday for all kids (HC-47)
- Review UI (Controleren): in the Aanpassen dialog the kid `<select>` has an option with text "Alle kinderen" for review items
  whose proposed kind is `holiday` or `study_day`, in addition to one option per kid; not for other kinds.
- Choosing it and saving sends `POST /api/app/review/:id/accept` with `{ edit: { kidId: null } }` (JSON null = all kids).
  With nothing chosen on an item that has `needs: "kid"`, the existing "kind is verplicht" error stays.
- Server: `edit.kidId === null` sets the Date's `kid_id` to NULL (clears an existing kid) and resolves the item.
