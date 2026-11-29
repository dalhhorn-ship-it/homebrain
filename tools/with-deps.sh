#!/usr/bin/env bash
# Run a command with node_modules available. Gate/slices run tests in a throwaway worktree that has none:
# link the main checkout's node_modules (found via the git common dir) before running.
set -e
if [ ! -e node_modules ]; then
  main="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)"
  if [ -d "$main/node_modules" ]; then ln -s "$main/node_modules" node_modules; else npm ci --prefer-offline --no-audit --no-fund; fi
fi
exec "$@"
