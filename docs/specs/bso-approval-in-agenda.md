# PRD: BSO-goedkeuring zichtbaar in de agenda

> Status: approved · 2026-12-01 · by user in chat · Owner: product-manager · Backlog: HC-53 (S)
> Renumbered HC-51 -> HC-53 on 2026-12-01 (HC-51 was taken on main by settings-kanban-channel). The locked acceptance test names still say "HC-51".

> Amendment 2026-12-05 (HC-57): scope item 5 and acceptance criterion 9 (the manual "Markeer als goedgekeurd" button) are reversed by docs/specs/mobile-cockpit-dws.md. The UI button is removed; the server approve/unapprove routes and the "Goedgekeurd" pill stay.

## Problem
Dan vraagt extra BSO-opvang aan per mail. Als de BSO terugmailt dat het goedgekeurd is, blijft de Date (bv. "Extra BSO-opvang Edial", 21 dec) in de Kalender op "Voorstel" (○) staan. Alleen "Bevestigd" zetten door Dan zelf leest hetzelfde als een echte goedkeuring, dus de agenda zegt niet dat de BSO akkoord is.

## Goal and success measure
Een Date die per mail door de BSO/school is goedgekeurd, toont overal duidelijk "Goedgekeurd". Succes: na de eerstvolgende triage-run met een goedkeuringsmail staat de Date op Goedgekeurd zonder handwerk van Dan.

## Users and user stories
- Als ouder wil ik in de agenda zien dat de BSO een aanvraag heeft goedgekeurd, zodat ik niet meer in de mail hoef te zoeken.
- Als ouder wil ik de goedkeuringsmail met één tik openen ("Open mail").

## Scope
1. Nieuwe `change`-actie `approved` in het triage-voorstelcontract en in automation/triage/PROMPT.md: triage stuurt die als een mail zegt goedgekeurd/akkoord/bevestigd voor een eerdere aanvraag (met titel en datum van de aanvraag).
2. Matchen (besluit 2026-12-01): eerst exacte genormaliseerde titel + startdatum (+ kind) zoals bij `moved`/`cancelled`; anders de enige niet-afgewezen Date op die startdatum (+ kind) waarvan de titel "bso" of "opvang" bevat. Meer dan één kandidaat = geen zekere match: reviewitem "Goedgekeurd?" op de eerste kandidaat is niet toegestaan, dus samenvattend reviewitem zoals bij geen match. Bij match met zekerheid >= 0,7: Date wordt `confirmed`, krijgt een vastgelegd "goedgekeurd per mail"-moment (nieuw optioneel veld, bv. `approved_at`) en de goedkeuringsmail wordt bronlink. Lagere zekerheid: reviewitem "Goedgekeurd?"; bevestigen doet hetzelfde.
3. Geen match: samenvattend reviewitem "Goedgekeurd (geen Date gevonden): <titel>"; er wordt geen Date aangemaakt.
4. UI: pill "Goedgekeurd" (groen, met ✓) in plaats van "Bevestigd" in Kalender (dagenlijst), Overzicht, Mijn week en wandscherm; maandraster toont ✓ in plaats van ◆/○. "Open mail" verwijst naar de laatste (goedkeurings)mail.
5. Handmatige actie "Markeer als goedgekeurd" op een Date (vangnet en voor al verwerkte mails, bv. Edial 21 dec): zet confirmed + goedgekeurd-moment, zonder bronlink. Ongedaan maken: "Goedkeuring weghalen" wist alleen het goedgekeurd-moment (status blijft confirmed).

## Non-goals
- Terugmailen naar de BSO of aanpassen hoe aanvragen verstuurd worden.
- Afwijzingen ("afgewezen") verwerken (zie open vraag).
- Een Date aanmaken uit een goedkeuring zonder bestaande aanvraag.

## Acceptance criteria
1. Given een Date "Extra BSO-opvang Edial" met status proposed op 21 dec, when een voorstel met `change` action `approved`, zelfde titel/datum en zekerheid 0,9 wordt gepost, then GET van de views toont die Date als confirmed met een goedgekeurd-moment, en de goedkeuringsmail staat in de bronlinks.
2. Given dezelfde Date, when het voorstel zekerheid 0,5 heeft, then de Date blijft proposed en er staat een reviewitem "Goedgekeurd?"; na bevestigen is het resultaat gelijk aan criterium 1.
3. Given geen passende Date, when een `approved`-voorstel wordt gepost, then er komt één reviewitem "Goedgekeurd (geen Date gevonden): <titel>" en er is geen nieuwe Date.
4. Given een goedgekeurde Date, when Dan de Kalender opent, then de dagenlijst toont "Goedgekeurd" met ✓ (niet "Bevestigd" of "Voorstel") en het maandraster toont ✓ op die dag.
5. Given een handmatig bevestigde Date zonder mailgoedkeuring, then die toont nog steeds "Bevestigd".
6. Given hetzelfde `approved`-voorstel twee keer gepost, then de uitkomst is gelijk aan één keer (idempotent, geen dubbele bronlink of reviewitem).
7. Given een Date die al `rejected` of verwijderd is, when `approved` binnenkomt, then de status wordt niet stilzwijgend overschreven; er komt een reviewitem.
8. Given een Date "Extra BSO-opvang Edial" (proposed, 21 dec, Edial) en een `approved`-voorstel met titel "Aanvraag extra opvang" op 21 dec voor Edial, zekerheid 0,9, then die Date wordt goedgekeurd (match via datum + kind + bso/opvang). Met twee zulke Dates op die dag wordt geen van beide goedgekeurd en er komt één samenvattend reviewitem.
9. Given een Date met status proposed of confirmed, when Dan "Markeer als goedgekeurd" kiest, then de views tonen die Date als confirmed met goedgekeurd-moment en "Goedgekeurd"; "Goedkeuring weghalen" brengt de pill terug naar "Bevestigd".

## UX / behaviour notes
- "Goedgekeurd" wint van "Bevestigd" in de weergave zodra het goedgekeurd-moment gevuld is.
- Titel van de aanvraag in de mail kan afwijken; dat vangt de zekerheidsdrempel + review op.

## Risks and assumptions
- Grootste risico: claude koppelt een goedkeuring aan de verkeerde Date. Mitigatie: bestaande matching + drempel 0,7 met review eronder; bij de eerste weken Dan laten meekijken.
- Aanname: één goedkeuringsmail hoort bij één aanvraag-Date.
- Migratie is additief (nullable kolom), dus laag risico.

## Effort and sequencing
S (contract + prompt, match-logica, één migratie, label/icoon in 4 views). Geen afhankelijkheden. Waardelane.

## Decisions (2026-12-01, Dan: "ok" on the presented PRD; open questions settled on the presented recommendations)
1. Al verwerkte goedkeuringsmails: handmatige knop "Markeer als goedgekeurd" (scope 5), geen backfill.
2. Afwijzingen: later, eigen slice.
3. Zekerheid >= 0,7 keurt direct goed, daaronder review.
4. Matchen ook op datum + kind + bso/opvang in de titel (scope 2).
