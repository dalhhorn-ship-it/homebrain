# PRD: Sunday digest email in the app's design

> Status: approved · 2026-11-30 · by user in chat ("Ok", open questions on their recommended defaults) · Owner: product-manager · Backlog: M5 / HC-30

## Problem
Dan (2026-11-30) asked for the digest layout to be fixed so it fits the design system. Today `buildDigest` html is bare h3/ul/li, and the delivery run sends only `payload.text` (PROMPT.md rule 9, step mail.send). A test digest also showed relative links (APP_URL empty) and 48 Schoolnieuws lines. The mail should look like Parent OS, and a later design-system change should reach it without hand edits.

## Goal and success measure
GOAL.md: "Sunday digest replaces reading newsletters". Success: both parents read the digest in Gmail (web, Android) and iOS Mail without opening the app for the overview; a token change in the shared source shows up in the next digest with no mail-specific edit.

## Users and user stories
- As Dan or my partner, I want the digest to look like the app so that I recognise kid colours and kinds at a glance.
- As Dan, I want one token source so that a design-system change flows into the mail.
- As a parent, I want a short news section so that 48 lines do not bury the week.

## Scope
- Email-safe HTML: table layout, inline styles, max 600px, system font stack, no external images, fonts or JS.
- Header "Parent OS" plus week label; hidden preheader text (first key item of the week).
- Sections as cards: Komende week (date chip per kind in the app's kind colours, kid label), Taken (with owner), Toetsen per kid, Nog open, Schoolnieuws (max 8, then "+N meer in de app"), Automatiseringen (compact footer, one line per automation).
- One primary button "Open Parent OS" to APP_URL.
- Tokens: one small tokens module is the single source; the email renderer reads it directly, and app.css is generated from it by a build/check step (a test fails if app.css drifts). Chosen over a hand-kept copy because drift is the problem being solved.
- Dark mode: `prefers-color-scheme` block with dark tokens where supported; colours chosen to stay readable when clients auto-invert.
- Plain-text alternative stays (same content, cap applies).
- Delivery: PROMPT.md rule 9 and mail.send send `htmlBody` plus `body` (plain text), both copied as is from the payload. All safety rules stay: no composing or editing by the run, recipients allowlist unchanged.
- Links: when APP_URL is empty, the digest omits links and the button instead of emitting relative URLs (flagged in the run report).

## Non-goals
- Per-client pixel-perfect rendering (Outlook desktop), images/logo, interactive elements, push content, redesigning the app itself, changing digest content selection beyond the Schoolnieuws cap.

## Acceptance criteria
1. Given a digest, when rendered, then html contains no `<script>`, no `src=` pointing off-domain (none expected), no `@import` or external font, and a max width of 600px.
2. Given APP_URL is set, then every `href` is absolute https starting with APP_URL.
3. Given APP_URL is empty, then no relative href appears and no button is rendered.
4. Given user or mail-derived strings containing `<`, `&`, `"` or `<script>`, then they appear escaped in html.
5. Given a full week, then the header, preheader and all six sections are present, in order; empty sections are omitted (Automatiseringen always shown).
6. Given 48 news items, then 8 are listed plus "+40 meer in de app" in html and text.
7. Given tokens change in the tokens module, then the email colours change and app.css is regenerated; the drift test passes only when they match.
8. Given a payload, when the delivery run sends it, then the mail has `htmlBody` and `body` identical to `payload.html` and `payload.text`, and PROMPT.md rule 9 keeps its safety rules.
9. Manual: a test digest checked in Gmail web, Gmail Android and iOS Mail, light and dark, with Dan's sign-off.

## UX / behaviour notes
Date chip shows weekday and day, coloured by kind, with kid label beside the title. Long titles wrap, no truncation. Subject unchanged.

## Risks and assumptions
Riskiest: the Gmail connector's `htmlBody` renders our inline styles and dark block as expected. Test first: send one hand-built sample before the full renderer. Assumption: Gmail clips mails over about 100 KB, so the cap also protects against clipping.

## Effort and sequencing
M, 3 slices: (1) tokens module plus generated app.css with drift test; (2) HTML renderer, cap, escaping and tests; (3) PROMPT.md rule 9 update, test send, manual client check. Technical foundation plus value; after the mail-link spike in M5.

## Open questions
1. Should the digest keep working with empty APP_URL, or must the run fail instead? Default: omit links and note it in the run report.
2. Schoolnieuws cap of 8: right number? Default: 8.
3. Should dark mode follow the app's dark palette exactly? Default: yes, same tokens.
