# PRD: Landing hero visual ("Noise in, calm out")

> Status: draft (revision 2026-11-29: top tabs; first version approved 2026-11-29 by user in chat) · Owner: product-manager · Backlog: M3 LP-2 · Parent: docs/specs/landing-page.md (LP-1, approved)

## Problem
The hero is words and a form. A visitor has to read to get what Parent OS does: it takes the mess of school and BSO mail and gives back a few clear things. Dan wants that shown in one glance. Goal link: "a visitor understands in under 30 seconds what the system does" (landing-page.md, Goal).

## Goal and success measure
An animated picture in the hero that shows noise going in and calm coming out. Measure: Dan's review of the mock vs the page (side by side), plus the checks below. Sign-up rate stays the LP-1 measure (25 in 6 weeks); no new tracking.

## Users and user stories
- As a busy parent, I want to see mail turn into a calendar item, a task and a digest so that I get what it does without reading.
- As a visitor with reduced-motion on, I want a still picture so that nothing moves.
- As a screen-reader user, I want one short description so that I get the idea without the animation.

## Scope
1. A stage card in the hero, next to the headline and form. It matches Dan's approved mock (https://claude.ai/artifact/Lggyy3dXeEcpX5FkgFxbmT; copy in the session scratchpad, mode "How it works" excluded).
2. Content, as in the mock: 6 input cards drift on thin curved lines into a core (orb, rings, clock 06:59 to 07:00, status line "6 new · waiting", then "reading n of 6", then "6 read · 4 kept"). Two are noise ("lice check" reply, "photo album link") and produce nothing. Four outputs snap in on the right: Calendar (green pill), Task (one owner), Test practice (3 practice days), Sunday digest (cyan pill).
3. Layout: compact hero. From 900 px the card sits right of the headline and is about 330 px tall; below that it sits under the hero text. Things always flow left to right (inputs, core, outputs), also on phones, where the card is about 250 px tall and output cards show only their type and title.
4. Motion: about 18 s loop, slow easing, no flashes. Pauses when off-screen. Reduced motion: one still frame, all connected, outputs shown.
5. Language: NL page has Dutch labels and status line; EN page English. Role description translated.
6. Small caption on both pages: the examples are invented.
7. Dark only: the whole landing site (both pages, privacy and thank-you pages) becomes dark, using the existing dark tokens. The visual is dark-native, and a dark card on a light page looks wrong. Remove the light palette; set `theme-color` to the dark background.
8. Fonts: self-host Geist and Geist Mono (woff2, Latin subset, `font-display: swap`) from the landing Worker. No Google Fonts: LP-1 promises no trackers, and a third-party font request leaks every visitor's IP.
9. Plain JS file and CSS in `landing/public`, no libraries, no external scripts.
10. (Revision) Top tab bar on `/` and `/en/` to ease browsing: logo left, tabs, the existing language switch right. Tabs are anchors to sections: EN "How it works" (#h-how), "Calendar" (#h-demo), "Privacy" (#h-quiet), "For kids" (#h-kids), plus a "Join" button tab (#h-cta, the waitlist form). NL: "Hoe het werkt", "Agenda", "Privacy", "Voor kids", "Aanmelden". Labels to be confirmed in build.
11. (Revision) Bar is sticky, dark surface, 1px bottom hairline, at most 56 px tall, safe-area aware. Active tab gets a beacon underline while scrolling. Tabs work without JS; JS only adds the highlight. Smooth scroll unless reduced motion; sections get scroll-margin-top so the bar never covers a heading.
12. (Revision) On phones the tab row scrolls sideways inside itself (chosen as simplest; no collapsing), touch targets at least 44 px.

## Non-goals
- The "How it works" scroll section (mock mode B).
- A light-theme version of the visual.
- Any change to sign-up, the Worker, KV, or the calendar demo logic.
- Real data, real screenshots, real names.
- Separate pages per tab (it stays one page with anchors).
- Tabs on privacy and thank-you pages (they keep their current header).

## Acceptance criteria
1. Given `/` and `/en/` at 1280 px, when loaded, then the stage card sits right of the headline and form, and the headline and form are still visible without scrolling.
2. Given 360 px width, then the flow is still left to right, the card is at most 280 px tall, there is no horizontal scroll, and no layout shift when the animation starts (card height is fixed before JS runs).
3. Given the page is open, when the loop plays, then the sequence matches the mock: items drift in, noise items produce nothing, clock goes 06:59 to 07:00, status line goes through its 3 states, 4 outputs appear, loop is about 18 s, no flashing.
4. Given the visual is scrolled out of view or the tab is hidden, then the animation is paused.
5. Given `prefers-reduced-motion: reduce`, then a single still frame is shown with all items connected and all 4 outputs visible, and nothing moves.
6. Given JavaScript is off, then the still frame is shown (same as criterion 5).
7. Given a screen reader, then the visual is one `role="img"` with a text description in the page language; the cards inside are `aria-hidden`.
8. Given the NL page, then all visual text is Dutch; given the EN page, all English. The invented-examples caption is present on both.
9. Given any landing page (index, en, privacy, thanks, both languages), then it is dark whatever the system setting, and text contrast meets AA.
10. Given a page load, then fonts come from our own origin and the browser makes no request to any other host.
11. Given the visual's own files, then JS plus CSS is under 15 KB gzipped, and fonts add at most 60 KB (woff2, two files).
12. Given the change, then the existing tests in `landing/test` pass and the sign-up form, calendar demo and privacy pages work as before.
13. Given the build is done, then one screenshot each of NL and EN at 360 px and 1280 px, plus one reduced-motion screenshot, are attached for Dan.
14. (Revision) Given `/` or `/en/`, when loaded, then a `<nav aria-label>` bar sits at the top with logo, 4 section tabs, a "Join" tab and the language switch, in that page's language.
15. Given the user scrolls, then the bar stays at the top, is at most 56 px tall, has a dark surface with a 1px bottom hairline, and respects the safe-area inset.
16. Given the user scrolls into a section, then its tab shows a beacon underline and `aria-current="true"`; other tabs have neither.
17. Given a tab is clicked, then the page goes to that section (smooth unless reduced motion), the heading is not hidden under the bar, and "Join" lands on the waitlist form.
18. Given JavaScript is off, then all tabs still jump to their sections; only the highlight is missing.
19. Given 360 px width, then the tab row scrolls sideways inside itself, the page has no horizontal scroll, each tab is at least 44 px high, and the bar stays at most 56 px.
20. Given keyboard use, then every tab shows a visible focus ring, and tab order is logo, tabs, language switch.
21. Given the tab feature, then no new dependency is added, the extra JS is under 2 KB gzipped, and criterion 10 (fonts)'s no-other-host rule still holds.

## UX / behaviour notes
- Dutch label ideas (copy to be confirmed in build): "Studiedag", "Toestemmingsformulier museumbezoek", status "6 nieuw · wachten", "6 gelezen · 4 bewaard".
- Focus order and the form are unchanged; the visual is not interactive.
- Suggested description (EN): "Six school and BSO messages flow into Parent OS. Two are noise and are dropped. Four become a calendar item, a task, test practice days and a Sunday digest."

## Risks and assumptions
- Riskiest: dark-only on a page that was light and dark. Assumed fine: it is Dan's call and it removes a second theme to test. Cheap check: Dan sees the screenshots.
- Motion may distract from the form. Mitigation: slow, quiet, pauses off-screen; the form keeps its place.
- Small phones: the left-to-right flow is tight at 360 px; output cards drop their pill and detail there. Criterion 2 and the 360 px screenshot cover it.
- Self-hosting adds a few tens of KB; fixed by the budget in criterion 11.

## Effort and sequencing
M (unchanged after the tabs revision: a small bar, ~2 KB JS, no new files of note). Value lane, after LP-1 is live. Rigor stays fast track L1: no acceptance suite, node tests stay green, screenshot check as in criterion 13. One slice: both pages together, since the CSS and JS are shared.

## Open questions
1. Fonts: self-host. Settled at approval (default taken, no objection).
2. Dutch wording of the example cards: proposed in build, reviewed by Dan in the screenshots. Settled at approval.
