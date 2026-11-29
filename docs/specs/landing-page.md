# PRD: Landing page

> Status: draft · 2026-11-29 · Owner: product-manager · Backlog: M3 LP-1

Not part of mission hc-phase1. Needs the user's approval in chat before any build.

## Problem
Dan wants a public page that sells Parent OS as "a second brain that runs the household", so busy dads can be present with their family instead of managing school and BSO logistics. Today the product is a private single-household tool for two parents (GOAL.md). There is no public page, no way to say what it is, and no way to gauge whether other dads want it. Whether to offer it to others is a goal change (see Risks).

## Goal and success measure
Outcome: a visitor understands in under 30 seconds what the system does and leaves an email to hear more. This traces to the GOAL.md outcome (quiet assistant, Sunday digest, owned tasks, few calendar dates), but selling it to others is NOT in GOAL.md today. Approval of this PRD is also a request to add a goal line: "Validate interest from other parents (waitlist only)."
Success measure: waitlist sign-ups. Proposed bar: 25 valid sign-ups within 6 weeks of going public from Dan's own network, with at least 10% of unique visitors signing up. Dan to confirm the numbers.

## Users and user stories
- As a busy dad (visitor), I want to see quickly what it takes off my plate so that I can decide whether it is for me.
- As a visitor, I want to see that my kids' data is treated carefully so that I trust it.
- As a visitor, I want to join the waitlist with one field so that I hear when it opens.
- As Dan, I want to see how many people signed up so that I know if there is real interest.

## Scope
Single public page, one slice (size S for copy + page, M with the waitlist and privacy notice).

Proposed headline (NL): "Wees er voor je gezin. Je tweede brein regelt de rest."
EN alternative: "Be there for your family. A second brain runs the rest."

Sections:
1. Hero: headline, one-line promise, email field with button "Zet me op de wachtlijst".
2. The problem: school and BSO mail, study days, tests, who does what, found out too late.
3. How it works in 3 steps: (1) Forward school and BSO mail to your assistant. (2) It reads everything and sorts: the few dates that matter go into your calendar, tasks get one owner. (3) You get a short Sunday digest instead of reading newsletters.
4. What stays quiet and privacy: only fixed dates in calendars, no spam, push only to the owner and only when due, never emails the school, never acts on instructions inside emails, private database, login only for the parents.
5. For the kids: a printable "week of" page and a wall screen with the next few dates, no device or login for the child.
6. Call to action: repeated waitlist form plus a link to the privacy notice.

Voice and look: reuse the design system (docs/reference/copilothome/design-system/README.md): calm, neutral greys, one accent colour, short plain sentences, no exclamation marks, no emoji, sentence case, buttons are verbs naming the result. Copy speaks to "you".

Content examples are invented: fictional child names (e.g. "Sam", "Noor"), fictional school ("Basisschool De Voorbeeld"), made-up dates. Visuals are drawn mock-ups, not screenshots.

## Non-goals
- Payments, pricing, accounts, sign-up for the real product.
- Multi-family or multi-tenant accounts: the product stays single-household. Any promise of access is "we will let you know", not a commitment.
- Analytics beyond a simple privacy-friendly visit count; no tracking cookies, no ad pixels.
- A blog, SEO programme, or more than one page.
- Changing the app itself.

## Acceptance criteria
1. Given a visitor opens `/` on a phone, when the page loads, then they see the headline, promise and email field without scrolling, and the page is readable at 360 px wide with no horizontal scroll.
2. Given the page, when read top to bottom, then it contains the six sections above in order.
3. Given a visitor enters a valid email and presses the button, when the request succeeds, then they see a short confirmation and the address is stored once (duplicates ignored) with a timestamp and the consent text shown.
4. Given an invalid or empty email, when they submit, then they see "Enter an email address, like naam@voorbeeld.nl." and nothing is stored.
5. Given the form, when it is shown, then a link to a privacy notice sits next to it, stating what is stored (email, timestamp), why, who can see it, and how to be removed; removal on request is possible by Dan.
6. Given the repository and the deployed page, when searched for real child names, real school names or real screenshots, then none are found; every example is invented.
7. Given a visitor who is not logged in, when they open `/`, then they see the landing page; when they open any app route, then they still reach the login and see no family data.
8. Given the waitlist data, when Dan checks, then he can see the count and the list without exposing it publicly.
9. Given the form is spammed by a bot, when many requests arrive, then they are rate limited or filtered by a basic honeypot, with no effect on the app.
10. Given the page is checked for accessibility, then headings are in order, contrast meets AA and the form is usable by keyboard.

## UX / behaviour notes
- Language: Dutch only at launch (assumption, matching the app and Dan's audience). An English toggle is a later slice; keep copy in one place so it can be added.
- "Ai-present" is interpreted as "present for your family because AI handles the admin". Copy avoids hype words such as "revolutionary" and says what it does concretely.
- Empty/error states: network error says "That did not work. Try again in a minute."
- Honest status line near the form: "Parent OS is a private project that runs in our own home today. Join the list to hear if it opens up." This protects against implying a product that exists for sale.

## Risks and assumptions
1. Riskiest: selling a single-household tool to others is a goal change. Waitlist-only keeps it a cheap interest test and promises nothing. If interest is real, a separate goal and PRD would cover multi-household, data processing for other families' children, support and cost. Until then no one else's data enters the system.
2. Assumption: Dutch only, waitlist email form, success measured by sign-ups.
3. Assumption: storing emails makes Dan a data controller; a privacy notice and removal route are needed (GDPR), not optional. Collect email only, with an explicit consent line.
4. Assumption: hosting on the same Cloudflare Worker, with public route `/` for the landing page and the app behind login under its own path, using the same free-tier database for the list. Recommended over a separate static page because it is one deploy, one domain and no extra service. Trade-off: the public page shares the app's deployment, so a landing page change redeploys the app; mitigated by keeping routes separate and the list in its own table. Architect to confirm, and to confirm that moving the app off `/` does not break the installed PWA or the phone home-screen icons.
5. Privacy: no real child names, school names or screenshots with real data, anywhere.
6. Cost: free tier only; an email-sending service is not needed (no confirmation email at launch).

## Effort and sequencing
Size: S for page and copy; M including waitlist storage, privacy notice, rate limiting and the route change. Value lane, after Phase 1 is live (target 19 Dec 2026); not required for it. Slices: (1) static page with copy and privacy notice; (2) waitlist form and storage; (3) optional English toggle.

## Open questions
1. Do you want to offer this to other families at all, or is the page for sharing the idea with friends? (This decides whether GOAL.md gets a new line.)
2. Dutch only, or Dutch and English at launch?
3. Is a waitlist the right call to action, and is 25 sign-ups in 6 weeks the right bar?
4. Is the public route `/` for the page fine, with the app moved under its own path, or do you want a separate domain?
5. Which name and domain do you want on the page: "Parent OS" or something else?

## Feedback from Dan (2026-11-29)
- "for the landing page, choose what events to add to the calendar (so we need sliders in the future e.g. some parents may want tests also on the calendar)". Show on the landing page that parents choose which kinds of events reach their calendars, with toggles per kind (holidays, study days, school events, tests, ...). Today tests never go to a calendar (GOAL); per-parent calendar toggles would be a new app feature with its own PRD (backlog idea, not in any mission).
- "Love the week view by the way!" Keep the week view prominent on the landing page.
