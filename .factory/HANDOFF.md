# Handoff — 2026-11-29 ~evening — LP-2 hero visual: PRD approved, build starting

## Task
Dan asked for a cinematic "Noise in, calm out" second-brain visual on the landing page. Decisions in chat: hero placement (not How it works), whole site dark only, compact hero with left-to-right flow on all widths (also phones). PRD docs/specs/landing-hero-visual.md approved ("approve", 2026-11-29). Open questions settled: self-host Geist fonts; Dutch example wording proposed in build, Dan reviews in screenshots.

## State
- LP-1 is merged to main (PR #3 merge 315c6d2); landing/ on this branch == main. LP-1 still [~] in BACKLOG until live smoke test (ask Dan for workers.dev URL).
- LP-2 [~] in docs/BACKLOG.md. Branch claude/awesome-albattani-i6inje (main merged in at ea1d219).
- Reference mock (v2, the look to match): https://claude.ai/artifact/Lggyy3dXeEcpX5FkgFxbmT ; local copy /tmp/claude-0/-home-user-homebrain/f7c95b60-d4bb-5691-b89f-6536e0314ca6/scratchpad/parentos-second-brain-mock.html (scratchpad may be wiped). Mode B (scroll section) in the mock is out of scope.
- Build: delegated to a `developer` subagent (landing/public: hero.js + CSS, self-hosted fonts, NL/EN labels, dark-only tokens). Verify its commit, `node --test landing/test/*.test.js`, screenshots NL/EN 360 + 1280 + reduced motion.

## Update (later)
- LP-2 built: 794bd9d + polish 6b1033c + phone reorder (visual above form <900px). Tests 14/14. check.sh fails only on pre-existing docs/INDEX.md doc budget (fix before done).
- Dan asked for top tabs: PRD revised (criteria 14-21), Status draft revision, waiting for Dan's re-approval. Then build tabs, then offer PR to main.

## Next steps
1. Verify developer result against PRD criteria 1–13; send Dan screenshots (SendUserFile) and Dutch wording.
2. check.sh + metrics test; push branch; Dan opens/merges PR to main (agents never merge to main). Fast track L1.
3. After live: tick LP-1 and LP-2.

## Watch out
- Dan: plain words, one recommendation. Don't infer pronouns.
- No third-party requests from the landing page (no Google Fonts).
- No Cloudflare credentials here; deploy only via git integration.
