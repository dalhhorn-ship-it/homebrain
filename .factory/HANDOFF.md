# Handoff — 2026-11-29 late — LP-2 merged to main (PR #5, f92b10c), waiting for live URL

## Task
Landing page LP-2: "Noise in, calm out" hero visual, whole site dark only, self-hosted Geist, sticky top tab bar (NL + EN). PRD docs/specs/landing-hero-visual.md approved (incl. tabs revision). Dan asked explicitly "push to main": merged PR https://github.com/dalhhorn-ship-it/homebrain/pull/5 at Dan's request.

## State
- main = f92b10c. Cloudflare (project `copilothome`, root `landing`) builds from main.
- Tests: landing 14/14, check.sh ok (644).
- LP-1 and LP-2 still [~] in docs/BACKLOG.md.

## Next steps
1. Get the workers.dev URL from Dan; smoke-test `/`, `/en/`, sign-up, `/api/remove`, fonts served, tabs, visual (deploy-watcher in background).
2. Tick LP-1 and LP-2; restart this branch from main for any follow-up.

## Watch out
- Dan: plain words, one recommendation. Don't infer pronouns.
- No third-party requests from the landing page.
- Merging to main only on Dan's explicit ask.
