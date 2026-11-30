// Moved test (HC-36): once the "Verplaatst?" review item is accepted, open practice cards the system made move with the test.
// Done cards and cards whose due date was changed by hand stay. Nothing is created or deleted here.
import { cardSig, practiceMoments, startDateOf, type CardRow, type Store } from "../../../core";
import type { Db } from "../../../platform/db";
import { addDays, localParts } from "../../../platform/clock";

const PRACTICE_TITLE = /^(Oefenen|Herhalen): /;
const keyIndex = (k: string): number => { const m = /\|m(\d+)$/.exec(k); return m ? Number(m[1]) - 1 : 0; };

export async function movePracticeCards(
  store: Store, db: Db, testId: string, oldStart: string, newStart: string, nowIso: string,
): Promise<number> {
  const oldDay = startDateOf(oldStart), newDay = startDateOf(newStart);
  if (oldDay === newDay) return 0;
  const today = localParts(new Date(nowIso)).date;
  const cards = (await store.listCards()).filter((c) => c.test_date_id === testId && c.type === "oefenen" && PRACTICE_TITLE.test(c.title));
  const sigOf = async (c: CardRow) =>
    (await db.prepare("SELECT ref FROM source_links WHERE item_type = 'card' AND item_id = ? AND ref LIKE 'sig:%'").bind(c.id).first<{ ref: string }>())?.ref ?? null;

  // Position in the series: triage cards carry it in their key, + Plan cards by due order.
  const ranked = cards.map((c) => ({ c, key: c.system_key?.startsWith("triage|oefenen|") ? keyIndex(c.system_key) : -1 }));
  const byDue = ranked.filter((x) => x.key < 0).sort((a, b) => (a.c.due ?? "").localeCompare(b.c.due ?? "") || a.c.created_at.localeCompare(b.c.created_at));
  byDue.forEach((x, i) => { x.key = i; });

  const target = practiceMoments(newDay, today);
  let moved = 0;
  for (const { c, key } of ranked) {
    const m = target[key];
    if (!m || c.status !== "open" || c.column === "done" || !c.due || c.due === m.due) continue;
    const sig = await sigOf(c);
    let untouched: boolean;
    if (sig) untouched = sig === cardSig({ title: c.title, owner: c.owner, due: c.due, kidId: c.kid_id }) && c.system_key === null;
    else if (c.system_key?.startsWith("triage|oefenen|")) {
      const made = localParts(new Date(c.created_at)).date;
      const was = new Set([made, today].map((d) => practiceMoments(oldDay, d)[key]?.due));
      if (key === 0) { const legacy = addDays(oldDay, -2); was.add(legacy < made ? made : legacy); } // the old single card: 2 days before, never in the past
      untouched = was.has(c.due);
    } else untouched = false;
    if (!untouched) continue;
    await store.updateCard(c.id, { due: m.due });
    if (sig) await db.prepare("UPDATE source_links SET ref = ? WHERE item_type = 'card' AND item_id = ? AND ref LIKE 'sig:%'")
      .bind(cardSig({ title: c.title, owner: c.owner, due: m.due, kidId: c.kid_id }), c.id).run();
    moved++;
  }
  return moved;
}
