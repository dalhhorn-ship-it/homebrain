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

### 2026-11-29 — Template self-tests not hermetic in a project copy  [software-product] [tooling] [upstream]
Guard tests defaulted CLAUDE_PROJECT_DIR to the real repo, so an active mission's branch-safety blocked `git push -n origin main`; test_pack snapshots copied the project's build/lint/test commands into the "template"; test_size asserted template-only alerts. Tests now use an empty temp project dir, blank factory.json commands in the snapshot, and gate on template mode; create temp dirs lazily (the runner imports modules in the parent, so import-time mkdtemp leaks).
