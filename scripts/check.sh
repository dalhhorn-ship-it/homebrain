#!/usr/bin/env bash
# Fast structural checks for the template itself (runs in CI and before commits).
set -euo pipefail
cd "$(dirname "$0")/.."
FULL=""; [ "${1:-}" = "--full" ] && FULL="--full"  # HC-41: force the self-tests even when their inputs are unchanged
python3 -m json.tool factory.json >/dev/null
python3 -m json.tool .claude/settings.json >/dev/null
python3 scripts/docs_index.py --check
# HC-56 / ADR 0021: SQL guard (src/platform/sql-guard.test.ts). `vitest --changed` never selects it, so run the one file here (about 1 s).
if [ -d node_modules ] && [ -f src/platform/sql-guard.test.ts ]; then npx vitest run src/platform/sql-guard.test.ts --reporter=dot >/dev/null || { echo "check: FAILED - sql-guard (src/platform/sql-guard.test.ts)" >&2; exit 1; }; fi
# Tests must never change the real repo's git config (TD-021: a test that copied a git worktree shared its config; fixed,
# run_tests.py also names the set). Snapshot it, restore it and fail loudly if touched.
GITCFG="$(git rev-parse --git-common-dir 2>/dev/null)/config"
CFGSNAP=""
if [ -f "$GITCFG" ]; then CFGSNAP="$(mktemp)"; cp "$GITCFG" "$CFGSNAP"; fi
check_gitcfg() {
  if [ -n "$CFGSNAP" ]; then
    if ! cmp -s "$GITCFG" "$CFGSNAP"; then
      cp "$CFGSNAP" "$GITCFG"; rm -f "$CFGSNAP"
      echo "check: FAILED - a test changed the real repo's .git/config (restored); see TD-021" >&2; exit 1
    fi
    rm -f "$CFGSNAP"
  fi
}
trap check_gitcfg EXIT
# Same tests as `unittest discover -s .factory/tests`, run in parallel worker processes (FAST-1).
# TEST_SUMMARY=<file> appends a per-set timing table (CI step summary). Self-tests are reused locally when inputs are identical (HC-41); CI always runs in full.
if [ -f scripts/run_tests.py ]; then
  python3 scripts/run_tests.py --reuse $FULL ${TEST_SUMMARY:+--summary "$TEST_SUMMARY"}
else
  python3 -W ignore::ResourceWarning -m unittest discover -s .factory/tests -q
fi
python3 scripts/metrics.py --no-dashboard record check >/dev/null  # feeds the dashboard Gates tab
echo "check: ok"
