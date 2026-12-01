# Public contract for HC-51 / HC-52 acceptance tests (slug triage-near-duplicates)

Source: docs/specs/triage-near-duplicates.md, docs/design/triage-near-duplicates/design.md ("Architect decision"), ADR 0020.
Tests speak to it only through `helpers.ts`.

- Triage: existing automation API (`/api/automation/v1`, runs, mails, finish). A proposal item without `group` has no kid.
- Review item: `reason = "possible_duplicate"`, `target_id` = id of the existing Date; nothing else (Date, Cards) is created until decided.
- `GET /api/app/review`: entry has `id`, `reason`, and `duplicate { existing {id,title,hasPracticeCards,...} | null, proposed {title,...}, fill: string[] }`;
  `fill` holds "kind" | "tijd" | "notitie" | "bron" | "oefenkaarten". Entries are an array or wrapped in `items`/`entries`/`review`.
- Decide: `POST /api/app/review/:id/accept {decision: "merge"|"apart"}`; 2xx on success, 4xx when already decided.
  `POST /api/app/review/:id/discard` is refused (4xx) for this reason and leaves it open.
- Run report (`GET /api/app/runs`): `made.possibleDuplicates` (counted only when a new item is created), separate from `made.duplicates`.
- Idempotency: re-running the same content (new messageId) adds no second item (open or merge) and, after "apart", none either.
- HC-52: groups are rows in table `groups(name, kid_id)`; seeded "Groep 6B" -> Loui, "Groep 1/2B" -> Edial. Test c13 inserts "Groep 6A" for the two-group case.
- Merge result checked: kid filled, all-day existing + timed proposed becomes timed at the proposed instant (Europe/Amsterdam), existing time and notes kept,
  a source link added, practice cards only when absent (`cards.type = "oefenen"`, `test_date_id`).

Note: c2, c3, c4 and the below-0.6 / two-6x-group variants are negative guards that already pass before the build, so they were dropped (not admitted). Criteria 2-4 are therefore unmapped by design.
