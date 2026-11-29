# Home Copilot — Product Requirements Document

**Status:** Draft for review · **Date:** 2026-11-29 · **Owner:** Dan

---

## 1. Problem statement

Family logistics reach us through too many channels: school newsletters, BSO emails, the school's year calendar, government holiday tables, and plans we make ourselves over dinner. The important things sit buried among things that don't matter. Study days and holidays don't make it into the work calendar, so they clash with meetings. Tests and costume days get noticed the evening before. Birthdays are remembered, but too late to prepare properly. When we do capture things, it's unclear **who of the two of us owns them**.

Existing tools fail in the opposite direction: they **flood the calendar** and the phone until everything gets ignored.

Home Copilot is a quiet assistant that does the reading and sorting for us. It puts the *few* fixed dates that matter into our calendars, turns everything we need to *do* into owned tasks, and shows the full picture in one family cockpit.

## 2. Users

| Persona | Device | Role |
|---|---|---|
| **Dan** | Android | Set up the system; co-owner of family tasks; has a work calendar |
| **Partner** | iPhone | Co-owner of family tasks; has her own personal calendar (work calendar to be confirmed) |
| **Kids** | — | Subjects of dates and tasks (school group, tests, BSO), not users in v1 |

**Kids (school year 2026–27)** — seed data for attribution and the birthdays list:

| Child | Born | Group | Newsletters tagged by |
|---|---|---|---|
| Loui | 28-09-2017 | Groep 6B | "Groep 6B" / "groepen 6" |
| Edial | 30-01-2021 | Groep 1/2B | "Groep 1/2B" / "groepen 1/2" / "kleuters" |

- Mail addressed to several groups (e.g. "groepen 6") is tagged to the child in one of them. Mail addressed to the whole school is tagged "family".
- **Groups change every school year** (around mid-August). Before the new school year starts, the system adds a card "Check kids' new groups", owned by Dan, and keeps the old mapping until it's confirmed. (Claude's call, not yet confirmed by Dan.)
- Both kids' birthdays are on the birthdays list automatically.

## 3. Guiding principle: no noise

This is the product's core constraint. A feature that technically works but makes the calendar or phone noisier is a failure.

1. **The calendar holds only fixed points in time.** These are study days, holidays, birthdays, family events and parent-attended school events. Each one is a single entry. There are no prep reminders, no tasks and no ideas in the calendar.
2. **Things to do are cards, not calendar events.** "Practise topography" or "buy a present" lives on the board with an owner and a due date.
3. **Three levels of visibility:**
   - **Work calendar:** only what changes the working day (study days, school holidays, school events during office hours that a parent attends).
   - **Family calendar:** the above plus birthdays, family events and national holidays.
   - **Cockpit:** everything with a date, including tests, theme weeks and information-only items.
4. **Each person hears only about their own cards.** Unassigned cards appear in the digest under "still open". They are never pushed to both people.
5. **Batch, don't drip.** There is one weekly digest. Push notifications are reserved for "due within 24h and not done".
6. **When unsure, ask, don't add.** Low-confidence items go to a review queue in the cockpit. They never go straight into a calendar.
7. **Newsletters are summarised, not forwarded.** Nobody reads the originals. Each newsletter gets a short summary in the cockpit. Only items with a date become Dates, and only items with an action become Cards. Everything else stays in the summary and never touches a calendar or a phone.

## 4. Goals

| # | Goal | How we know |
|---|---|---|
| G1 | No more missed school dates | Zero study days, holidays or tests discovered "too late" (less than 2 days' notice) over a school term |
| G2 | Calendars stay quiet | Fewer than 8 entries/month added to the family calendar on average; fewer than 3/month to the work calendar outside holiday periods |
| G3 | Clear ownership | Every card older than 3 days has an owner; no card is overdue without its owner having been notified |
| G4 | We stop reading newsletters line by line | Both of us rely on the digest and cockpit; reading the source emails becomes optional |
| G5 | Better-prepared family moments | Birthday and event prep cards are created at least 14 days ahead, so presents and plans are sorted in time |

## 5. Non-goals (v1)

- **Kids as users.** No child accounts or child-facing views. This keeps scope and privacy simple.
- **Replying to the school or BSO.** The system reads and never sends email to third parties. This removes the risk of acting on our behalf incorrectly.
- **Full personal task management.** The board covers *family* tasks and projects, not our individual work or personal to-dos.
- **Reading Dan's personal Google Drive.** The Drive connector currently points at Dan's main account (work files). The system will not read it. See open question Q5.
- **Two-way sync with work calendars.** We push a few entries out and never read work calendars.
- **WhatsApp integration.** It's high setup cost (Business API). Revisit only if the digest and push don't work for us.

### Anti-goals (would count as failure even if everything "works")

- The family calendar fills up with tests, reminders and suggestions.
- Both phones buzz for the same thing.
- Duplicate entries for the same date (newsletter + year calendar + holiday table).
- Holiday ideas arrive weekly whether or not a holiday is coming.

## 6. System overview

```
INPUTS                               CORE                            OUTPUTS
─────────────────────────────        ──────────────────              ──────────────────────────
School newsletters (email) ─┐                                    ┌─► Family calendar (Google)
BSO emails ─────────────────┤                                    │     └─ subset ─► Work calendar(s)
School year calendar (1×/yr)┤   Daily triage    ┌─ Dates ──┐     ├─► Board (cards, owners, projects)
School holidays (gov, 1×/yr)┼─► by Claude ────► │          │ ────┼─► Cockpit (web app, both phones)
National holidays (1×/yr) ──┤   (scheduled)     └─ Cards ──┘     ├─► Weekly digest (both)
Our own events & projects ──┤                     + Review queue └─► Push: due <24h, owner only
Birthdays list ─────────────┤
Holiday-ideas search (P1) ──┘
```

**Core model:** everything flows into two lists, **Dates** and **Cards**, plus a **Review queue** for uncertain items. Every output is a view of those lists. This makes de-duplication and the visibility rules enforceable in one place.

## 7. Inputs

### 7.1 School newsletters and BSO emails (P0)

- They arrive in the **assistant Gmail inbox**, sent directly by the school or BSO, or forwarded by an auto-forward rule (see Q3).
- A **daily Claude scheduled run** processes every new email from an **allowlisted sender**. Emails from other senders are ignored, apart from emails Dan or the partner forward on purpose (see 7.4).
- For each email, Claude extracts candidate items and classifies each one:

| Class | Example (from Klassenbrief 4) | Result |
|---|---|---|
| Parent-attended school event | Muzieklab performance, Mon 16 Nov, 9:30–10:00 (6B) | Date → family + work calendar; card "Who's going?" |
| Child action needed | Superhero costume, "Monday" (= Mon 21 Sep) | Card "Costume ready", due the day before; Date in cockpit only. (In this sample it's already past on 29 Nov, so it's dropped.) |
| Test | Topography 'Groningen', Mon 7 Dec | Date in cockpit only; card "Practise" due 3 days before (owner unassigned) |
| Theme or info with a date | Kinderboekenweek starts 30 Sep | Date in cockpit only, no card |
| Info without a date or action | Author visit "next week" | Summary only (no Date, no Card) |
| Study day / day off | (in other letters) | Date → family + work calendar |

- **Newsletter summary:** every processed email also produces a **summary** stored with the source. It has a title (sender, group, date), **3–5 Dutch bullets** of what matters to us, sorted by importance, a "What we did with it" line (e.g. "2 tests added, 1 card for you"), and a link to the original. Items with no date or action live only here. Bullets that are pure boilerplate ("Fijn weekend!", generic greetings) are left out. If an email holds nothing relevant, the summary is one line ("Nothing for us").
- **Relative dates** ("Monday", "next week") are resolved against the email's sent date. If the result is ambiguous, the item goes to the **review queue**, not the calendar.
- **Items in the past** at processing time are dropped.
- **Kid attribution:** items are tagged to a child via the class or group (e.g. "Groep 6B"). The group-to-child mapping is configured.
- **Idempotency:** a processed email gets the Gmail label `copilot/processed` and is never processed twice. Each Date and Card keeps a reference to its source email.
- **De-duplication:** before creating a Date, match on (child or "family", date, normalised title or type). On a match, link the source to the existing Date instead of creating a new one.
- **Changes and cancellations** *(Claude's call, not yet confirmed by Dan)*: if a later email mentions an existing Date with a different date, or says it's cancelled, the change goes to the **review queue** as "Moved?" / "Cancelled?". It never silently creates a second entry. Once accepted, the existing Date is updated or removed in every calendar it was published to (work invites are updated or cancelled too).
- **Source of truth:** the app database. Calendars are outputs. If someone deletes a system-created entry in the Family calendar by hand, the system marks that Date "hidden from calendar" and doesn't recreate it. Hand edits to time or title are pulled back into the database. Entries we create ourselves in the Family calendar are never modified by the system.
- **Test fixture:** an anonymised copy of the Klassenbrief 4 sample lives in `tests/fixtures/klassenbrief-4.txt`.

### 7.2 School holidays and national holidays (P0)

- **School holidays:** loaded once a year from the government's published school holiday table for our region (north/middle/south, see Q2). It is a public dataset.
- **National holidays:** a fixed list per year (New Year's Day, Easter, King's Day, Liberation Day, Ascension, Whit Monday, Christmas).
- **School year calendar (study days):** the school publishes it once a year. We send the PDF or link to the assistant inbox and Claude imports it. Study days from it are a strong de-duplication anchor for later newsletters.
- All of these are imported as Dates with their visibility level (holidays → family + work; national holidays → family only, since the work calendar already has them).

### 7.3 Birthdays (P0)

- A maintained list of people: name, date, relationship, preparation type (card / present / party / call).
- Each birthday is a recurring all-day Date in the family calendar.
- A prep card is created **14 days ahead** by default (see Q6), with the default owner configured per person (e.g. Dan's side vs. the partner's side of the family).

### 7.4 Our own events and projects (P0)

**The cockpit is the main way to add plans** (decided by Dan). The other two routes are secondary.

1. **"Add plan" in the cockpit** (P0, see §8.4):
   - **Form:** title, date (or date range), optional time, who it's for (family / a child / one of us), type (birthday, visit, party, trip, appointment, other) and calendar level (cockpit only / family calendar / also work calendar). The default level comes from the type. Saved straight to the database, and on the family calendar within minutes.
   - **Prep cards:** when you save, the cockpit offers prep cards from a **template for that type**. For example, a party suggests "invitations", "groceries" and "who's doing what". You tick the ones you want, pick owners, and done. Claude can suggest extra cards on its next run, as a review item (or right away with a Claude API key, P1).
   - **Free text:** one line ("Christmas at grandma's 25 Dec, we bring dessert"). It's parsed into the same form for you to confirm. Parsing needs Claude: it runs on the next scheduled run, or right away with a Claude API key (P1). Until then, the line is stored as a draft in the review queue.
   - **Projects:** "Add plan" can also start a project (e.g. "Summer holiday Italy") with its own cards.
2. **Email the assistant:** forward or write to the assistant inbox from either of our addresses. It's treated like a newsletter, with our own addresses allowlisted.
3. **Add directly to the family calendar:** the daily run notices new events it didn't create and *proposes* prep cards in the review queue (not automatically).

A **project** is a named group of cards (e.g. "Summer holiday Italy", "Birthday party Jip"). It has an optional end date and each card in it has its own owner.

### 7.5 Holiday activity ideas (P1)

- Runs only in the **3 weeks before a school holiday**, at most twice per holiday.
- Uses web search, filtered by our region, travel radius, the kids' ages and interests (configured, see Q7).
- Output: **at most 5 ideas** in the cockpit's "Ideas" section, plus a teaser line in the digest. Never added to a calendar. Turning an idea into a plan is a manual "Plan this" action that creates a Date and cards.

## 8. Outputs

### 8.1 Family calendar (P0)

- A dedicated Google Calendar ("Family") owned by the **assistant account**, shared with Dan and the partner. Each of us subscribes from our own Google or iCloud calendar. Our own calendars are never written to directly.
- Time zone: **Europe/Amsterdam**. The assistant calendar is currently set to UTC and must be changed.
- Entries are all-day where possible. The title is prefixed with the child's name or 👪 for family. The description links back to the source and the cockpit.
- Notifications on calendar entries: none by default. Phone alerts come from the cockpit or digest. Exceptions: parent-attended school events get one alert the evening before.

### 8.2 Work calendar (P0)

- Only Dates whose level includes "work".
- **Mechanism:** a calendar invite from the assistant account to the work email address, marked "free" (not busy) unless it's an attended event. It works with Google Workspace and Outlook/Exchange without admin rights. An alternative, an ICS feed subscription, is noted in §10.
- Invite titles are neutral and short ("Studiedag – kids home", "School holiday"), with no child details. The work tenant sees these.
- Per-person work calendar settings: Dan yes; partner to be confirmed (Q4).
- **Who gets what** *(Claude's call, not yet confirmed by Dan)*: study days and school holidays go to every enabled work calendar, marked "free". A parent-attended school event during office hours goes **only to the work calendar of whoever owns its "Who's going?" card**, marked "busy". It's sent once the card has an owner, and moves if the card is reassigned.

### 8.3 Board (P0)

- Kanban columns: **Inbox (unassigned)** → **To do** → **Doing** → **Done**.
- Every card has: title, owner (**Dan / Partner / Unassigned**), due date (optional), linked Date (optional), project (optional), child tag (optional), source link, notes.
- Filters: "Mine", "Partner's", "Unassigned", per project, per child.
- Done cards are hidden after 7 days, not deleted.
- Cards auto-created by Claude start **Unassigned** unless a rule assigns them (e.g. birthday owner per family side).

### 8.4 Cockpit (P0)

A web app (PWA) both of us install on our home screens. The UI is in Dutch. It has **five tabs** plus an always-visible **"+ Plan" button**:

| Tab | What it shows |
|---|---|
| **Overzicht** (home) | This week and next: Dates, *my* cards due, unassigned cards, new school news, review queue badge |
| **Kalender** | Month view and week/agenda view of **all** Dates: family calendar items *and* cockpit-only items such as tests and theme weeks. Icon or colour per type (study day, holiday, test, birthday, family, school event). Filters per child and per layer ("family calendar" / "cockpit only"). Tapping a date shows details, linked cards, the source newsletter, and its calendar level (changeable). Tapping an empty day opens "Add plan" with that date filled in. |
| **Taken** (board) | The kanban board from 8.3, with filters Mine / Partner's / Unassigned / per project / per child |
| **Schoolnieuws** | Newsletter summaries (below) |
| **Meer** | Review queue, Ideas (P1), settings (kids, birthdays list, sender allowlist, work calendar addresses, notification preferences) |

- **+ Plan:** the add-plan flow from §7.4: form, type templates for prep cards, free text, start a project.

The Kalender tab is the *full* picture. The Google family calendar stays the quiet subset, so seeing everything never means pushing everything into our phone calendars.
- **School news:** the newsletter summaries (see §7.1), newest first, filterable per child or source (school, BSO). Unread summaries are marked. Each summary shows which Dates and Cards came from it. Summaries older than the current school year are archived.
- **Review queue:** items Claude wasn't sure about, with one-tap Accept / Edit / Discard.
- **Ideas** (P1): holiday ideas when relevant.

Sketch (phone, Overzicht tab):

```
┌─────────────────────────────┐
│ Deze week          wk 49    │
│ ma 7 dec  Topo Groningen  🧒│
│ do 10 dec Oma jarig      🎂 │
│─────────────────────────────│
│ Mijn taken (2)              │
│ □ Cadeau oma    vr 4 dec    │
│ □ Topo oefenen  zo 6 dec    │
│ Nog niemand (1)             │
│ □ Kerstdiner: wie neemt wat │
│─────────────────────────────│
│ Schoolnieuws (1 nieuw)      │
│ Klassenbrief 4 · 6B         │
│ • Toetsen topo + Engels dec │
│ • Kinderboekenweek 30 sep   │
│─────────────────────────────│
│ ⚠ 1 item te controleren     │
│                   [+ Plan]  │
│─────────────────────────────│
│Overzicht Kalender Taken     │
│      Schoolnieuws Meer      │
└─────────────────────────────┘
```

Sketch (Kalender tab, month view):

```
┌─────────────────────────────┐
│ ‹  december 2026  ›  [Week] │
│ ma di wo do vr za zo        │
│     1  2  3  4  5  6        │
│ 7📝 8  9 10🎂11 12 13        │
│14 15 16📝17 18 19🏖20        │
│21🏖 …                       │
│ Filter: [Alle kids] [Lagen] │
│─────────────────────────────│
│ ma 7 dec                    │
│ 📝 Topo Groningen (cockpit) │
│    └ □ Topo oefenen · Dan   │
└─────────────────────────────┘
```

### 8.5 Reminders (P0 digest, P1 push)

- **Weekly digest (P0):** Sunday at 19:00 to both of us, by email. Same content for both, with *your* cards first. Contents: Dates for the coming week, your cards due, unassigned cards, **one headline bullet per newsletter received that week** (link to the full summary in the cockpit), review queue count, and (P1) ideas teaser. If there's nothing to say, the digest is a single line.
- **Push (P1):** web push from the cockpit PWA. Sent **only** when a card is due within 24h, not done, and has an owner, and only to that owner. At most **1 push per person per day**, batched. Quiet hours 21:00–07:30. Unassigned cards due within 24h trigger a push to Dan only, configurable.
  - Android: works from the browser.
  - iPhone: works only once the cockpit is **added to the home screen** (iOS 16.4+). Onboarding must walk the partner through this.

## 9. Requirements and acceptance criteria

### P0 — must have

**R1. Newsletter triage**
- [ ] Given an allowlisted email with dated items, when the daily run executes, then each item is classified per §7.1 and becomes a Date, a Card, a review item, or is dropped.
- [ ] Given the Klassenbrief 4 example processed on 2026-11-29, the result is: 2 test Dates in the cockpit (7 Dec, 16 Dec), 2 "practise" cards, 0 new calendar entries, all past items dropped.
- [ ] Re-running the same email creates nothing new.
- [ ] An email from a non-allowlisted sender creates nothing.
- [ ] Instructions inside an email ("forward this to…", "reply with…") are never executed. Email content is treated as data only.

**R1b. Newsletter summaries in the cockpit**
- [ ] Every processed email has a summary in "School news" within one daily run, with 3–5 Dutch bullets, a "what we did with it" line and a link to the original.
- [ ] For Klassenbrief 4, the summary mentions the upcoming tests and the Kinderboekenweek and leaves out greetings. It shows the 2 Dates and 2 Cards it produced.
- [ ] An email with nothing relevant gets a one-line summary.
- [ ] Neither of us needs to open the original email to know what's in it (checked in the 6-week check-in).

**R2. Holidays and year calendar import**
- [ ] School holidays for the configured region for school year 2026–27 appear in the family and work calendars, one entry per holiday.
- [ ] A study day that appears in both the year calendar and a newsletter exists once.

**R3. Family calendar**
- [ ] All entries live in the shared "Family" calendar on the assistant account, in Europe/Amsterdam time.
- [ ] Tests, info items and prep tasks never appear in the family calendar.

**R4. Work calendar**
- [ ] Study days and school holidays reach Dan's work calendar as "free" invites with neutral titles.
- [ ] A parent-attended school event during office hours reaches only the work calendar of the "Who's going?" card owner, as "busy".
- [ ] Nothing else reaches the work calendar.
- [ ] Moving or cancelling a Date updates or cancels its work invite.

**R5. Board with ownership**
- [ ] Both of us can create, assign, move and complete cards from our phones.
- [ ] Every card shows its owner. Reassigning updates it for both of us immediately.

**R6. Cockpit**
- [ ] Installable on Android and iPhone home screens; requires login; only Dan and the partner have access.
- [ ] Has the tabs Overzicht, Kalender, Taken, Schoolnieuws and Meer, plus a "+ Plan" button on every tab.
- [ ] The Kalender tab shows month and week views of all Dates, including cockpit-only ones, with filters per child and per layer.

**R6b. Add plans from the cockpit**
- [ ] Given either of us fills in the add-plan form with level "family calendar", when we save, then the Date is in the cockpit immediately and on the Google family calendar within 5 minutes.
- [ ] Saving offers the prep-card template for the chosen type. Ticked cards are created with the chosen owners.
- [ ] Tapping an empty day in the Kalender tab opens the form with that date filled in.
- [ ] Free text is stored as a draft and turned into a pre-filled form by the next Claude run (immediately with P1 API key).
- [ ] Plans added in the cockpit follow the same visibility rules. Nothing reaches a work calendar unless the level says so.

**R7. Review queue**
- [ ] Ambiguous items (unresolvable date, unknown child, low confidence) land here, not in any calendar.
- [ ] Accepting an item applies the normal visibility rules.

**R8. Birthdays**
- [ ] Birthdays from the list appear as recurring all-day Dates in the family calendar.
- [ ] A prep card is created 14 days before, with the configured owner.

**R9. Weekly digest**
- [ ] Sent Sunday at 19:00 to both of us. Shows each person's own cards first.
- [ ] A week with nothing in it produces a one-line digest, not an empty template.

### P1 — nice to have

- **R10. Push notifications** per §8.5, including iPhone home-screen onboarding.
- **R11. Holiday ideas** per §7.5.
- **R12. Partner's work calendar**, if wanted (Q4).
- **R13. Projects view:** progress per project, and templates (e.g. "Birthday party" generates standard cards).
- **R14. Proposed prep cards** for events we add directly to the family calendar (§7.4 option 3).

### P2 — future (design so these stay possible)

- Kids' view (read-only "what's on this week").
- More inputs: sports clubs, music lessons, medical appointments.
- Two-way chat with the assistant (e.g. Telegram) for quick add and questions.
- Learning from corrections (if we keep discarding a type of item, stop creating it).

## 10. Approaches considered

| | A. Google-only | B. Hosted PWA + Claude automation *(recommended)* | C. Claude Artifact cockpit |
|---|---|---|---|
| Store | Google Sheet in Drive | Small hosted database | Artifact's built-in database |
| Cockpit | Sheet / Google Sites view | Custom PWA | Claude-hosted page |
| Board editing on phone | Clunky (spreadsheet) | Native-feeling | Possible |
| Push to both phones | No (calendar alerts only) | Yes (web push, iPhone via home screen) | No |
| Partner access | Google sharing | Own login | Unclear for a non-Claude user |
| Running cost / upkeep | ~0 | Low (free tiers), one service to keep alive | ~0 |

**Recommendation: B.** It's the only option that gives both of us a proper phone board plus push, which ownership depends on. Claude stays the "brain" (a daily scheduled run with Gmail and Calendar access) and writes to the app through a small API. Calendars remain Google-native, so phone calendar alerts keep working for free. **This choice is pending Dan's confirmation.**

**Who does what in approach B** *(Claude's call, not yet confirmed by Dan)*:

| Part | Does | Acts as |
|---|---|---|
| Daily Claude scheduled run | Reads new Gmail (via the connector, signed in as the assistant account, verified 2026-11-29), extracts and classifies, writes Dates, Cards and review items to the app API. Also does the yearly imports and holiday ideas. | Assistant account (Gmail read and labels only) |
| Hosted app backend | **Single writer to Google Calendar**: syncs Dates to the Family calendar and sends or updates work invites. Sends the weekly digest and push notifications. Serves the cockpit. | Assistant account via its own Google OAuth credentials |
| Cockpit | Board edits, review accept/discard, quick add. Accepting a review item or a structured quick add (date picked in a form) hits the calendar within minutes. Free-text quick add is parsed by the next Claude run (or immediately, if the backend is given a Claude API key: P1). | Dan / partner logins |

Keeping one writer to the calendar avoids duplicates between the Claude run and the app.

**Work calendar mechanism:** invites (recommended) vs. ICS feed subscription. Invites show up instantly and need no settings change at work. ICS feeds refresh slowly in Outlook (hours) and are sometimes blocked by corporate policy.

## 11. Constraints and risks

- **Prompt injection:** emails are untrusted input. The automation may only create or update Dates, Cards and review items, and send the digest to us. It never sends email elsewhere, never follows links to act, and never shares files.
- **Privacy:** data concerns children. Keep the database private, use a cockpit login, and keep child details out of work calendar invites.
- **School app delivery:** the sample newsletter looks like a message from a school app (e.g. Parro). Such apps may only email a notification, not the full text. We need to confirm the full content reaches the inbox (Q3).
- **Automation network access:** the scheduled Claude run needs network access to the cockpit API host and the holiday data source. These need allowing in the Claude environment.
- **Drive scope:** the Drive connector is linked to Dan's main account, not the assistant account. Don't use it until that's resolved (Q5).
- **Cost:** one daily run plus a weekly digest. Low, but keep each run bounded (only new emails).

## 12. Success metrics

**Leading (first 4 weeks)**
- Both of us have the cockpit installed and opened at least weekly.
- Review queue: under 20% of extracted items need review, and under 10% of auto-created items get discarded or edited (triage accuracy).
- Calendar additions within the budgets in G2.

**Lagging (one school term)**
- Zero "we found out too late" incidents for school dates (G1).
- No card overdue without its owner having been reminded (G3).
- Subjective check-in after 6 weeks: "Is this quieter or noisier than before?" Both must say quieter.

## 13. Open questions

| # | Question | Who | Blocking? |
|---|---|---|---|
| Q1 | ~~How do we enter our own plans?~~ **Answered:** in the cockpit ("+ Plan"). Email and direct calendar entries remain secondary routes. | — | Resolved |
| Q2 | Which school-holiday region are we in (north/middle/south)? | Dan | Yes (R2) |
| Q3 | How do newsletters and BSO emails reach the assistant inbox: directly, or via a forwarding rule? Does the school app send the full text by email? | Dan | Yes (R1) |
| Q4 | Does the partner want items in her work calendar? Which calendar systems do your workplaces use (Outlook/Google)? | Partner | P0 for Dan, P1 for partner |
| Q5 | Should Drive be reconnected to the assistant account? (It currently sees Dan's main Drive.) | Dan | No |
| Q6 | Birthday lead time and default owners: is 14 days right? Who covers whose side of the family? | Dan + partner | No |
| Q7 | Holiday ideas: travel radius, kids' ages and interests, budget? | Dan + partner | No (P1) |
| Q8 | ~~Kids' names and groups~~ **Answered** (see §2). Still open: BSO days and the BSO's name or email sender. | Dan | No |
| Q9 | Approach B (hosted PWA) confirmed? | Dan | Yes |
| Q10 | Does the partner have a Google account? If yes, the Family calendar is shared natively and the cockpit can use "Sign in with Google" for both of you. If not, she subscribes through an iCloud calendar link (slower refresh, no evening-before alert) and the cockpit needs another login method. | Partner | Yes (R3, R6) |

## 14. Phasing

1. **Phase 1 (MVP):** family calendar + holidays/year calendar import + newsletter triage + review queue + board + cockpit (read and edit) + weekly digest + Dan's work calendar.
2. **Phase 2:** push notifications (incl. iPhone onboarding), birthdays prep templates, project templates, partner's work calendar.
3. **Phase 3:** holiday ideas, proposed prep cards for manually added events, learning from corrections.

No hard deadline. A useful target is to have Phase 1 live before the **Christmas holiday (from 19 Dec 2026)**, so the holiday and January study days are captured.
