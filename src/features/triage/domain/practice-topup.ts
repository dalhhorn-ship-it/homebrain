// One-off top-up (HC-36): future tests with fewer practice cards than the shared rule gives get the missing ones.
// Never run automatically. Reached only through POST /api/automation/v1/practice-topup (bearer token), dry run unless {"apply": true}.
// Idempotent: a test that already has as many practice cards as moments (open or done) is left alone; done cards are never touched.
import { practiceMoments, practiceTitle, startDateOf, type Store } from "../../../core";

export interface TopUpResult { tests: number; toppedUp: number; cardsCreated: number; applied: boolean }

const isPractice = (c: { type: string; title: string }) => c.type === "oefenen" && /^(Oefenen|Herhalen): /.test(c.title);

export async function topUpPractice(store: Store, today: string, apply: boolean, oefenenOn = true): Promise<TopUpResult> {
  const res: TopUpResult = { tests: 0, toppedUp: 0, cardsCreated: 0, applied: apply };
  if (!oefenenOn) return res; // HC-51: the Kanban switch for Oefenen is off, so the system adds no practice cards
  const cards = await store.listCards();
  for (const d of await store.listDates()) {
    if (d.kind !== "test" || d.status !== "confirmed") continue;
    const day = startDateOf(d.start);
    if (day <= today) continue;
    res.tests++;
    const have = cards.filter((c) => c.test_date_id === d.id && isPractice(c));
    const moments = practiceMoments(day, today);
    let missing = moments.length - have.length;
    if (missing <= 0) continue;
    const taken = new Set(have.map((c) => c.due));
    const keys = new Set(cards.map((c) => c.system_key));
    let made = 0;
    // Fill free moments first (due not already used by an existing practice card), then any remaining ones.
    const order = [...moments.filter((m) => !taken.has(m.due)), ...moments.filter((m) => taken.has(m.due))];
    for (const m of order) {
      if (missing <= 0) break;
      const systemKey = `practice-topup|${d.id}|m${m.index + 1}`.slice(0, 100);
      if (keys.has(systemKey)) continue; // already exists: createCard would ignore it, so neither count it nor create it
      missing--; made++;
      if (!apply) continue;
      const r = await store.createCard({ title: practiceTitle(m, d.title), type: "oefenen", due: m.due, kidId: d.kid_id, testDateId: d.id, systemKey });
      if (!r.created) { made--; }
    }
    if (made > 0) res.toppedUp++;
    res.cardsCreated += made;
  }
  return res;
}
