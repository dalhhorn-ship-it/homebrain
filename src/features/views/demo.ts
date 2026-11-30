// Anonymised demo data for local `npm run dev` (invented names; kids come from the migration seed). Never runs in production.
import { createStore } from "../../core/store";
import type { Clock } from "../../platform/clock";
import { addDays, todayLocal } from "../../platform/clock";
import type { Db } from "../../platform/db";
import { standinAuth } from "../auth/provider";
import { finishRun, startRun, submitMail } from "../triage/domain/triage";
import fixtureMails from "../triage/fixtures/mail-import.fixture.json";
import { createProcessedStore } from "../triage/store";

/** Dutch name of a school holiday starting on this date (the demo holiday sits at today + 21 days, so any month is possible). */
export function holidayName(start: string): string {
  const names: Record<string, string> = { "02": "Voorjaarsvakantie", "04": "Meivakantie", "05": "Meivakantie", "07": "Zomervakantie", "08": "Zomervakantie", "10": "Herfstvakantie", "12": "Kerstvakantie", "01": "Kerstvakantie" };
  return names[start.slice(5, 7)] ?? "Vakantie";
}

/** Seeds once when the database has no Dates yet. */
export async function seedDemo(db: Db, clock: Clock): Promise<boolean> {
  const s = createStore(db, clock);
  if ((await s.listDates()).length > 0) return false;
  const t = todayLocal(clock);
  const day = (n: number) => addDays(t, n);
  const at = (n: number, hhmm: string) => `${day(n)}T${hhmm}:00Z`;

  await s.createDate({ title: "Studiedag", start: day(2), kind: "study_day", allDay: true, visibility: "family", status: "confirmed" });
  await s.createDate({ title: "Schoolreisje Dierenpark Vondel", start: day(4), kind: "event", allDay: true, kidId: "edial", visibility: "family", status: "confirmed" });
  await s.createDate({ title: "Ouderavond groep 6B", start: at(6, "18:30"), kind: "event", kidId: "loui", visibility: "work", status: "confirmed", attend: true });
  await s.createDate({ title: "Verjaardag opa Piet", start: day(9), kind: "birthday", allDay: true, visibility: "family", status: "confirmed" });
  await s.createDate({ title: "Inleveren excursiebrief", start: day(3), kind: "deadline", allDay: true, kidId: "edial", status: "proposed", confidence: 0.6 });
  await s.createDate({ title: holidayName(day(21)), start: day(21), end: day(29), kind: "holiday", allDay: true, visibility: "family", status: "confirmed" });
  const toets = (await s.createDate({ title: "Toets rekenen: breuken", start: day(8), kind: "test", allDay: true, kidId: "loui", status: "confirmed" })).date;
  const toets2 = (await s.createDate({ title: "Toets topografie", start: day(15), kind: "test", allDay: true, kidId: "loui", status: "confirmed" })).date;

  for (const [i, n] of [[2, "Breuken oefenen: blad 1"], [4, "Breuken oefenen: blad 2"], [6, "Breuken: oefentoets"]] as const) {
    await s.createCard({ title: n, type: "oefenen", due: day(i), owner: "Dan", kidId: "loui", testDateId: toets.id, systemKey: `demo-oef-a-${i}`, column: "todo" });
  }
  for (const [i, n] of [[10, "Provincies: kaart oefenen"], [13, "Topografie: overhoren"]] as const) {
    await s.createCard({ title: n, type: "oefenen", due: day(i), kidId: "loui", testDateId: toets2.id, systemKey: `demo-oef-b-${i}` });
  }
  await s.createCard({ title: "Zwemspullen meenemen", type: "meenemen", due: day(1), owner: "Partner", kidId: "edial", column: "todo" });
  await s.createCard({ title: "Briefje dierenpark tekenen", due: day(3), owner: "Dan", kidId: "edial", column: "doing" });
  await s.createCard({ title: "Lunchgeld overmaken", due: day(5), column: "inbox" });
  await s.createCard({ title: "Oudergesprek inplannen", owner: "Partner", column: "inbox" });
  await s.createCard({ title: "Bibliotheekboeken terugbrengen", owner: "Dan", status: "done", column: "done" });

  await s.createSummary({ text: "Volgende week is er een studiedag; de kinderen zijn vrij. Op vrijdag gaat groep 1/2B op schoolreisje.", groupName: "Groep 1/2B", kidId: "edial" });
  await s.createSummary({ text: "Ouderavond groep 6B: de leerkracht bespreekt de eerste rapportcijfers.", groupName: "Groep 6B", kidId: "loui" });
  const d = (await s.listDates()).find((x) => x.title.startsWith("Inleveren"));
  if (d) await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "low_confidence", confidence: 0.6 });
  await seedFixtureMail(db, clock);
  return true;
}

/** HC-27: the anonymised mail-import fixture, run through the real triage submit (same rules as the import command).
 * Mails are re-dated to "now" so their weekday/relative dates land in the coming days. */
export async function seedFixtureMail(db: Db, clock: Clock): Promise<void> {
  const s = createStore(db, clock);
  const { runId } = await startRun(s, "triage");
  const deps = { db, store: s, processed: createProcessedStore(db), clock, allowlist: "@school.example.test,@bso.example.test" };
  for (const mail of fixtureMails) await submitMail(deps, runId, { ...mail, sentAt: clock.now().toISOString() });
  await finishRun(s, clock, runId, { tokensIn: 0, tokensOut: 0, leftOver: 0 });
}

/** Local demo sign-in: seeds and arms the stand-in identity (parent A). */
export async function devLogin(db: Db, clock: Clock): Promise<void> {
  await seedDemo(db, clock);
  standinAuth.signedInAs = "parent-a@example.test";
}
