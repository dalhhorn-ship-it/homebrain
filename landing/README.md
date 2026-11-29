# Parent OS landing page

A separate, self-contained page with a waitlist form. It has its own Cloudflare Worker (`copilothome`) and its own KV namespace. It has no access to the app, its database or any family data. Everything in the demo is invented. Spec: `docs/specs/landing-page.md`.

- `public/` static pages (Dutch, English under `en/`): index, privacy, thank-you, CSS, demo script, `tabs.js` (sticky top tab bar: anchors to sections, script only sets `aria-current` on the section in view), `hero.js` (hero animation "Noise in, calm out"; labels follow `html lang`; still frame for reduced motion and no JS) and `fonts/` (Geist and Geist Mono, Latin subset, OFL licence; no third-party requests). The site is dark only. Spec: `docs/specs/landing-hero-visual.md`.
- `src/worker.js` the `POST /api/waitlist` endpoint (honeypot, duplicate check, KV). All other requests go to the static assets.
- `test/worker.test.js` unit tests. No dependencies.

## Languages

Dutch lives at `/`, English at `/en/` (index, privacy, thanks), each with a visible NL/EN link. The Worker looks at `Accept-Language` on `/` and `/index.html`: Dutch if Dutch has the highest preference (or no header), otherwise a 302 to `/en/`. No cookie. The form sends a `lang` field, so messages, redirects and the stored consent text follow the page language.

## Check locally

    node --test landing/test/*.test.js

Optional: `npx wrangler dev` inside `landing/` serves the page and endpoint (KV is simulated locally).

## One-time Cloudflare setup

1. Create a KV namespace named `parentos-waitlist` (Cloudflare dashboard: Storage & databases, then KV). Paste its id in `landing/wrangler.jsonc` in place of `REPLACE_WITH_KV_NAMESPACE_ID`, or send the id to Claude.
2. Workers & Pages, Create, Import a repository: `dalhhorn-ship-it/homebrain`. Project name `copilothome`, root directory `landing`, production branch `main`, build watch paths include `landing/**`, deploy command `npx wrangler deploy`.
3. Merge the PR that contains only the landing work. The page goes live on the workers.dev URL.

## Seeing and removing the list

Open the KV namespace in the dashboard and look at the entries: each key is a lowercased email address, the value holds the address, timestamp and consent text. The number of entries is the count. To remove someone, delete their key.

Deploys: Cloudflare Workers Builds, project `copilothome`, production branch `main`, root directory `landing` (no leading slash).
Last build trigger: 2026-11-29.
