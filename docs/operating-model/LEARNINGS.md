# Learnings

> Append-only log written by `retro`. Each entry tags path(s) and a type; `[upstream]` entries should be copied back to the template repo.

Entry format:

```
### YYYY-MM-DD — short title  [path] [type] [upstream?]
What happened (1–2 lines, with metric if any). What we changed (file). Expected effect.
```

Types: `[practice]` `[tree-gap]` `[budget]` `[tooling]` `[anti-pattern]` `[security]` `[deploy]`

## Entries

### 2026-11-29 — Acceptance admit ignored JUnit runners  [software-product] [tooling] [upstream]
`acceptance.py map/admit` scanned only Python files, so a Vitest suite (acceptance.command) said "nothing to admit" and every slice failed `test-not-admitted`. scan_tests now also reads JUnit ids under `<slug>/` and criterion numbers from `cN:` names (describe prefix stripped); `--reference-dir` is not honoured by vitest, so run the second reading with a temporary `reference_command` that cd's into the merged worktree.
