# Instellingen: critique and redesign (2026-12-05)

Input: Dan, "Ik mis een goed settings screen". Scope: reorganise existing settings only. Tokens/components: design-system README (`.card`, `.form-card`, `.rows`, `.chip`, `Switch`, `.btn`, `.pill`, `--space-*`). Screenshots used local demo data.

## A. Critique
1. **Findability.** Phone path is hamburger > Meer (9th row) > Instellingen (last row, order 1000) > "Wat gaat waarheen" > then Ouders and the matrix. That is 4 taps to the settings that matter (who gets mail, what leaves the app). The iPad path is the same, minus the hamburger.
2. **The screen looks empty.** Instellingen shows one button, a Thema chip row, "Ingelogd als Dan" and the sentence "Meer instellingen volgen." Real settings (Ouders, channels) are hidden behind a button that reads like an action, not a section. The Ouders block does not appear on this screen at all.
3. **Grouping.** Unrelated things share one card: nav button, theme, account, logout. There is no section headings, no hierarchy: "Instellingen" and "Thema" are the only labels.
4. **Wording.** "Wat gaat waarheen" is cryptic. "Kind x kanaal" is developer language. "Per apparaat opgeslagen" is good but sits apart from the control. "Meer instellingen volgen" is filler. The sub-screen back button says "Instellingen" while the title says "Wat gaat waarheen".
5. **Navigation chrome.** Two stacked back levels ("‹ Meer", then "‹ Instellingen") with a top bar that still says "Meer". The page title never changes to where you are.
6. **Matrix on a phone.** Cards per kind exist (HC-38), but each switch is labelled only with the channel name repeated per card, and the explanatory notes ("Agenda + uitnodiging: ...", "Kanban: ...") sit far below, away from the switch they explain. The audit log and "Standaard herstellen" compete with the main content.
7. **Feedback.** Toggles auto-save with a toast ("Opgeslagen.") and an inline `role=status` line: that part is good, but both show at once and the inline line stays until the next action. Theme gives no feedback at all.

## B. Information architecture
**Decision: Instellingen becomes its own destination, not a Meer row.**
- Phone: add a gear icon button (44x44, `aria-label="Instellingen"`) in the top bar between the search icon and "+ Plan"? No: the bar is full at 390 px. Instead: add "Instellingen" as the last row of the hamburger menu, set apart by a divider below the 8 tab rows, and drop it from Meer. Meer keeps Controleren, Automatisering, Wandscherm. Result: 2 taps (menu, Instellingen).
- iPad/desktop: gear icon button at the right end of the top tab bar (before the search icon), 44x44, `aria-label="Instellingen"`, current state marked like a tab (underline). "Meer" stays as a tab.
- Deep link: keep `?tab=meer` open of "instellingen" working by redirecting to the new route (architect to confirm).

**Screen structure** (one scrolling page, section heading = `h2`, sections in this order, each a `.card`):
1. **Gezin** - "Ouders" (name, e-mail, "ontvangt mail en uitnodigingen" switch, max 2, last active parent's switch disabled with hint "Er moet minimaal één ouder actief blijven."). Kinderen: the existing kids list if it is already in parents-in-settings spec, otherwise omit (see E).
2. **Agenda en meldingen** - the channel matrix, retitled "Wat de app verstuurt" with the intro "Kies welke gegevens van de kinderen de app verlaten."
3. **Weergave** - Thema: Systeem / Licht / Donker (segmented, see below).
4. **Wandscherm** - one row linking to the existing Wandscherm section (chevron row "Wandscherm instellen").
5. **Automatisering** - one row linking to the existing section, with its status pill (e.g. "Actief") as the row's right side.
6. **Account** - "Ingelogd als Dan" and the "Uitloggen" button (secondary `.btn`, not red; last on the page). Remove "Meer instellingen volgen."
Wandscherm and Automatisering stay in Meer as well as linked here? No: single home. Links here open the existing section screens; Meer keeps them too (they are working screens, not settings). Open question 2.

**iPad (>= 744 px):** two columns: left sticky list of the 6 section names (anchor links, current one marked), right the content column (max 720 px). Landscape 1180 and portrait 820 both use this; below 744 px the left list is hidden and the page is one column. Headings are the anchors, so one DOM tree.

## C. Channel matrix on phone, no horizontal scroll
Keep the HC-38 single DOM tree, change the presentation under 744 px:
- One card per kind (`.card`, `h3` = kind label, e.g. "Toetsen"). Inside it one `.rows` row per channel, 56 px high: left the channel label (e.g. "Agenda + uitnodiging", "Kanban"), right the `Switch` (hit area 44x44 at least, whole row tappable). Not-applicable channels are hidden on phone (not shown as a disabled dash); the card lists only what can be changed. If a card would have no switches, omit it.
- Per-row helper text under the channel label (`muted`, one line): the existing two notes, moved next to their channel: "Geldt voor nieuwe en gewijzigde data." / "Geldt voor nieuwe kaarten uit mail."
- Accessible name per switch stays `${kind} in ${channel}`; state is announced by the switch (`role=switch`, `aria-checked`), never colour only (On/Uit text next to switch on phone is optional; recommended: yes, "Aan"/"Uit" 14 px muted).
- iPad: keep the grid (kinds as rows, channels as columns), sticky header row, switch cells 44x44.
- Under the matrix: "Standaard herstellen" as a text-style `.btn slim`, existing confirm (alertdialog) unchanged. "Wijzigingen" log becomes a collapsed disclosure ("Laatste wijzigingen", `<details>`, closed by default; summary 44 px high).

Section for Thema: the three chips become a segmented control (`role=radiogroup`, each `role=radio`, `aria-checked`, 44 px high, equal width on phone), helper line inside the card: "Alleen op dit apparaat." (replaces "Per apparaat opgeslagen.").

## D. Save behaviour and states
- **Everything auto-saves**, no Save button: switches are instant choices, a form would make a half-saved matrix. Feedback: ONE channel only, the global toast ("Opgeslagen.", 3 s, `role=status`, bottom, above safe area). Remove the inline duplicate status line. Theme applies instantly and needs no toast (the screen changing is the feedback).
- **Exception: parent e-mail field** is text, so it saves on blur or Enter (existing behaviour), with the toast, and inline validation message under the field ("Dit is geen geldig e-mailadres.") with `aria-describedby`; the old value stays until valid.
- **Failure:** switch snaps back, toast "Opslaan lukte niet. Probeer het opnieuw." (caution pill style, stays until dismissed or 8 s), focus stays on the switch.
- **Loading:** each section card shows 2 skeleton rows (not the word "Laden..."); sections load independently so Weergave and Account are never blocked.
- **Load error:** card with "Ouders laden lukte niet." plus a "Opnieuw proberen" button (today: text only, no way out).
- **Empty:** Ouders list empty: "Nog geen ouders ingesteld." (should not happen, show anyway). Matrix empty: "Er zijn nog geen meldingen om in te stellen."
- **Unauthorized (401):** existing `onUnauthorized` behaviour (back to login); no change.
- **Offline:** switches disabled with the line "Geen verbinding. Wijzigen kan straks weer." Theme still works (local).

## E. Leave out, and suggestions
Leave out: new settings, notification schedule, language, a profile page, a "Save" button, any extra nesting levels (no sub-screens except links to Wandscherm/Automatisering), removing the audit log (keep it, collapsed).
Missing (suggestions only, not in scope): (1) quiet hours for mail, (2) "Test-melding versturen" per parent to check that mail arrives, (3) a data-export/backup entry, (4) app version and last-sync line in Account.

## Touch and accessibility
All controls >= 44x44 (iPad and phone). Visible focus ring from tokens. Headings `h1` Instellingen, `h2` per section; the section-list on iPad is `nav aria-label="Instellingen"`. Gear button `aria-current="page"` when open. Switch names as above. Contrast: muted helper text must reach 4.5:1 on `.card` in both themes (check `--text-muted` on dark).

## For the architect
Routing for a top-level Instellingen (today it is a Meer section in `MoreView`, with `useBackLayer`); removing the second back level; whether the kids list from parents-in-settings exists as data; skeleton component availability.

## Open questions for Dan
1. Instellingen in the hamburger menu and a gear on iPad: fine, or do you prefer it kept under Meer but moved to the top of that list?
2. Should Wandscherm and Automatisering live only in Meer, only in Instellingen, or both (link)?
3. On a phone, hide channels that do not apply to a kind (my proposal), or show them greyed out?
4. Is "Wat de app verstuurt" a clear name, or do you prefer "Meldingen"?

## Recommendations
- Findability: own menu entry plus iPad gear, 2 taps.
- Grouping: six sections (Gezin, Agenda en meldingen, Weergave, Wandscherm, Automatisering, Account) on one page.
- Matrix: one card per kind, one 56 px switch row per channel, helper text next to the switch.
- Saving: auto-save, one toast, retry on load failure.
- Scope: reorganise only; suggestions listed in E.
