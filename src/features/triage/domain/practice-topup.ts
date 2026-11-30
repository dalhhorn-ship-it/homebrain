// One-off top-up (HC-36): future tests with fewer practice cards than the shared rule gives get the missing ones.
// Never run automatically. Reached only through POST /api/automation/v1/practice-topup (bearer token), dry run unless {"apply": true}.
// Idempotent: a test that already has as many practice cards as moments (open or done) is left alone; done cards are never touched.
import { practiceMoments, practiceTitle, type Store } from "../../../core";

export interface TopUpResult { tests: number; toppedUp: number; cardsCreated: number; applied: boolean }

const isPractice = (c: { type: string; title: string }) => c.type === "oefenen" && /^(Oefenen|Herhalen): /.test(c.title);

export async function topUpPractice(store: Store, today: string, apply: boolean): Promise<TopUpResult> {
  const res: TopUpResult = { tests: 0, toppedUp: 0, cardsCreated: 0, applied: apply };
  const cards = await store.listCards();
  for (const d of await store.listDates()) {
    if (d.kind !== "test" || d.status !== "confirmed") continue;
    const day = d.start.slice(0, 10);
    if (day <= today) continue;
    res.tests++;
    const have = cards.filter((c) => c.test_date_id === d.id && isPractice(c));
    const moments = practiceMoments(day, today);
    let missing = moments.length - have.length;
    if (missing <= 0) continue;
    const taken = new Set(have.map((c) => c.due));
    res.toppedUp++;
    // Fill free moments first (due not already used by an existing practice card), then any remaining ones.
    const order = [...moments.filter((m) => !taken.has(m.due)), ...moments.filter((m) => taken.has(m.due))];
    for (const m of order) {
      if (missing <= 0) break;
      res.cardsCreated++; missing--;
      if (!apply) continue;
      await store.createCard({
        title: practiceTitle(m, d.title), type: "oefenen", due: m.due, kidId: d.kid_id, testDateId: d.id,
        systemKey: `practice-topup|${d.id}|m${m.index + 1}`.slice(0, 100),
      });
    }
  }
  return res;
}
