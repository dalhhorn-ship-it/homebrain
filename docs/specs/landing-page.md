# PRD: Landing page

> Status: approved · 2026-11-29 · by user in chat (scope revisions 2026-11-29, Dan in chat: English by browser preference; inputs → outcomes story) · Owner: product-manager · Backlog: M3 LP-1

Not part of mission hc-phase1. Needs the user's approval in chat before any build. Revised 2026-11-29 after Dan's input: separate deploy, fast track, calendar-choice demo.

## Problem
Dan wants a public page that sells Parent OS as "a second brain that runs the household", so busy dads can be present with their family instead of managing school and BSO logistics. Today the product is a private single-household tool for two parents (GOAL.md). There is no public page, no way to say what it is, and no way to gauge whether other dads want it. Offering it to others is a goal change (see Risks).

## Goal and success measure
Outcome: a visitor understands in under 30 seconds what the system does and leaves an email to hear more. Purpose: gauge interest only. Waitlist only, promises nothing. Selling to others is NOT in GOAL.md today, so approval of this PRD also adds the GOAL.md line "Validate interest from other parents (waitlist only)."
Success measure: 25 valid waitlist sign-ups within 6 weeks of going public, from Dan's own network.

## Users
- As a busy dad (visitor), I want to see quickly what it takes off my plate so that I can decide whether it is for me.
- As a visitor, I want to choose what lands in my calendar so that it fits how my family works.
- As a visitor, I want to see that my kids' data is treated carefully so that I trust it.
- As a visitor, I want to join the waitlist with one field so that I hear when it opens.
- As Dan, I want to see how many people signed up so that I know if there is real interest.

## Scope
Single public page. Name on the page: "Parent OS". Proposed headline (NL): "Wees er voor je gezin. Je tweede brein regelt de rest."

Sections, in order:
1. Hero: headline, one-line promise, email field with button "Zet me op de wachtlijst".
2. The problem: school and BSO mail, study days, tests, who does what, found out too late.
3. How it works, as one story: what it listens to → what you get (revision 2026-11-29, Dan in chat). **Listens to (three groups):** (a) BSO, sports, school and clubs; (b) holidays, study days and birthdays; (c) things to do: ideas based on upcoming events and the weather, and local events to plan with the family. **Gives you oversight through (four outcomes):** AI calendar planning (the few dates that matter, in your calendar); the must-know information pulled out of the clutter and noise (short summaries, Sunday digest); a family kanban that helps you prepare and share the load evenly (every task one owner); a kid week overview (links to section 6). Honesty: items Parent OS does not do today (group c: weather-based ideas and local events; clubs and sports only where they mail you) carry a small "Later" / "Binnenkort" tag. Same wording and order in Dutch and English; the hero promise and the problem section use the same words for the inputs and outcomes.
4. You choose what lands in your calendar (new): see below.
5. What stays quiet and privacy: only fixed dates in calendars, no spam, push only to the owner and only when due, never emails the school, never acts on instructions inside emails, private database, login only for the parents.
6. For the kids: a printable "week of" page and a wall screen with the next few dates, no device or login for the child.
7. Call to action: repeated waitlist form plus a link to the privacy notice.

**Calendar-choice demo (section 4).** Copy idea: "Jij kiest wat in je agenda komt. De rest blijft in je zondagoverzicht." A row of on/off switches, one per event type, above a small drawn week view (Mon-Sun, invented dates, children Sam and Noor, Basisschool De Voorbeeld). The week view updates live as switches flip. It echoes the look of the app's printable week (HC-14). Defaults: on = vrije dagen/studiedagen, vakanties, ouderavonden/gesprekken, uitjes en excursies; off = toetsen, sportdag, inleverdeadlines. Demo only: nothing stored, no account. It previews the future per-parent setting (HC-22) and promises nothing.

Voice and look: reuse the design system (docs/reference/copilothome/design-system/README.md): calm, neutral greys, one accent colour, short plain sentences, no exclamation marks, no emoji, sentence case, buttons are verbs naming the result. Copy speaks to "you". Examples are invented: fictional child names, fictional school, made-up dates. Visuals are drawn mock-ups, not screenshots.

## Non-goals
- Payments, pricing, accounts, sign-up for the real product.
- Multi-family or multi-tenant accounts: the product stays single-household. Any promise of access is "we will let you know".
- The real per-parent calendar setting in the app (which event types go into my calendar, e.g. tests): backlog HC-23, own PRD.
- Analytics beyond Cloudflare's own built-in metrics; no tracking cookies, no ad pixels.
- A blog, SEO programme, or more than one page.
- Changing the app itself.

## Hosting and delivery
- Own deploy, separate from the app: folder `landing/` in this repo, own Cloudflare Workers project (static assets plus a tiny Worker for the waitlist endpoint), on its workers.dev URL at first, custom domain later.
- The app Worker (wrangler.jsonc at repo root), its routes and the PWA are untouched.
- Waitlist storage: a Workers KV namespace owned by the landing project only. Dan creates it once in the Cloudflare dashboard.
- Cloudflare builds it from git with root directory `landing/` and build watch path `landing/**`, so app changes never redeploy it and vice versa.
- Going live = a small PR to main containing only the landing work, which Dan merges (agents never push to main).

**Delivery (fast track, Dan's call).** Rigor L1 for this item: no locked acceptance-test suite, no second reading. Instead: a few unit tests for the waitlist endpoint (valid, invalid, duplicate, honeypot) plus a quick manual check at 360 px.

## Acceptance criteria
1. Given a visitor opens the page on a phone, when it loads, then they see the headline, promise and email field without scrolling, and it is readable at 360 px with no horizontal scroll.
2. Given the page, when read top to bottom, then it contains the seven sections above in order.
3. Given a valid email and a press of the button, when the request succeeds, then they see a short confirmation and the address is stored once (duplicates ignored) with a timestamp and the consent text shown.
4. Given an invalid or empty email, when they submit, then they see "Enter an email address, like naam@voorbeeld.nl." and nothing is stored.
5. Given the form, when shown, then a link to a privacy notice sits next to it, stating what is stored (email, timestamp), why, who can see it, and how to be removed; removal on request by Dan.
6. Given the repository and the deployed page, when searched for real child names, real school names or real screenshots, then none are found.
7. Given this work is merged, then the app is not changed by it, and the landing project has no access to family data or the app's database.
8. Given the waitlist data, when Dan checks, then he can see the count and the list in Cloudflare without exposing it publicly.
9. Given a bot spams the form, when requests arrive, then a honeypot field filters them and nothing is stored for them.
10. Given the page is checked for accessibility, then headings are in order, contrast meets AA and the form is usable by keyboard.
11. Given the calendar-choice demo, when a visitor flips a switch, then events of that type show or hide in the week view at once; every switch and the week view work by keyboard; and with JavaScript off the default week is shown. Nothing is stored or sent.
12. Given a visitor opens `/`, when their browser prefers Dutch, then they get the Dutch page; otherwise the English page (`/en/`). Both pages carry a visible NL/EN switch, the English page has the same seven sections, demo, privacy notice and form, and form messages and the thank-you page come in the page's language. English error text: "Enter an email address, like name@example.com."

## UX notes
- Dutch and English at launch (Dan in chat, 2026-11-29: "also have an english version based on browser preferences"). `/` picks the language from the browser (Dutch if preferred, else English); `/nl/`-style links are not needed: Dutch stays at `/`, English at `/en/`, with a manual switch. No cookie.
- "Ai-present" means "present for your family because AI handles the admin". No hype words; say concretely what it does.
- Network error: "That did not work. Try again in a minute."
- Status line near the form: "Parent OS is a private project that runs in our own home today. Join the list to hear if it opens up."

## Risks
1. Riskiest: selling a single-household tool to others is a goal change. Waitlist-only keeps it a cheap interest test. If interest is real, a separate goal and PRD covers multi-household, other families' children's data, support and cost. Until then no one else's data enters the system.
2. Storing emails makes Dan a data controller (GDPR): privacy notice, consent line and removal route are required. Email only.
3. Fast track means weaker test coverage; mitigated by the small surface (one page, one endpoint, no family data) and the separate deploy.
4. The demo could read as a promise of the feature; the copy says it is a preview and the status line stays near the form.
5. Cost: Cloudflare free tier only; no confirmation email at launch.

## Effort
Slice 1 (fast track, live), size M: page, calendar-choice demo, privacy notice, waitlist form, endpoint, KV, honeypot. English version by browser preference added to slice 1 at Dan's request (2026-11-29). Value lane; not required for Phase 1.

## Open questions (defaults apply if you say go)
1. Dutch and English at launch, chosen by browser language (decided by Dan).
2. Bar: 25 sign-ups in 6 weeks.
3. Name: "Parent OS".
4. Start on the workers.dev URL; custom domain later.
5. Purpose: gauge interest, waitlist only, promises nothing; GOAL.md gets the line "Validate interest from other parents (waitlist only)" on approval.
6. Demo defaults as listed above (tests, sportdag and deadlines off).
