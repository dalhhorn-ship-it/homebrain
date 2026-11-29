# Handoff — 2026-11-29 ~19:00 — LP-1 landing page: done, PR #2 waiting for Dan to merge

## Task
Dan: "separate progress the landing page and bring it live separately ... fast track, skip rigorous testing. bring live to cloudflare." Plus a "choose what lands in your calendar" demo (switches), and "also have an english version based on browser preferences". Dan approved the PRD in chat ("approve").

## State
- PRD docs/specs/landing-page.md approved (+ scope revision: English by browser language, criterion 12). GOAL.md line added. BACKLOG LP-1 [~]; HC-22 (per-parent calendar categories in the app) added, PRD to write.
- Built in landing/ (own Workers project "parentos-landing", KV binding WAITLIST, placeholder id): commits 9d56ca8, copy trim after it. Tests: `node --test landing/test/*.test.js` (8 pass before English).
- English version (en/ pages, pickLang Accept-Language, per-language messages): being built by a developer subagent; verify its commit, tests, screenshot lp-en-360-fold.png in scratchpad.
- check.sh: doc budget fixed (498efef); rerun after English lands.
- Branch claude/adoring-knuth-5w7u7r (has all Phase 1 work; PR #1 to main still pending Dan).

## Update ~19:00
- English + inputs→outcomes story built; reviewer verdict ship (7503f50, `Review: ship`); local gate PASS. KV id wired; Cloudflare project is named `copilothome` (wrangler name matches). PR https://github.com/dalhhorn-ship-it/homebrain/pull/2 open; Dan to merge. Cloudflare builds failed only because main lacks landing/.
- After merge: ask Dan for the workers.dev URL, smoke-test NL/EN, sign-up and /api/remove; tick LP-1.

## Next steps (older)
1. Verify English build; run check.sh; push branch.
2. Make a landing-only branch off origin/main (e.g. claude/landing-page) with just landing/ (+ PRD), push, open PR to main — Dan merges (agents never merge to main). Approved plan says "a small PR to main containing only the landing work".
3. Send Dan the Cloudflare steps (landing/README.md): create KV "parentos-waitlist" → id into landing/wrangler.jsonc; Workers & Pages → import repo, root `landing`, prod branch main, watch path `landing/**`; merge PR. Then deploy-watcher in background once a URL exists.
4. Tick LP-1 when live. Republish dashboard artifact (see old handoff: https://claude.ai/artifact/26kZii7ybp45ynQBB47X8D).

## Watch out
- Dan: plain words, one recommendation. Fast track = L1 (no acceptance suite).
- Error texts are Dutch on NL page (PRD criterion 4 English text applies to /en/).
- No Cloudflare credentials in this container; deploy only via git integration.
- Code writes need [~] item with approved PRD (LP-1 is fine).
