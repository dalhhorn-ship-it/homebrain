import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { standinAuth } from "../auth/provider";

type T = ReturnType<typeof createTestApp>;
const cookieOf = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(name + "="))?.split(";")[0] ?? null;
async function signIn(t: T): Promise<string> {
  standinAuth.signedInAs = "parent-a@example.test";
  const login = await t.request("/auth/login");
  const loc = new URL(login.headers.get("location")!, "http://localhost");
  const cb = await t.request(loc.pathname + loc.search, { headers: { Cookie: cookieOf(login, "__Host-hc_oauth")! } });
  return cookieOf(cb, "__Host-hc_session")!;
}
const get = (t: T, c: string, p: string) => t.request(`/api/app/review${p}`, { headers: { Cookie: c } });
const post = (t: T, c: string, p: string, body: unknown, origin = "http://localhost") =>
  t.request(`/api/app/review${p}`, { method: "POST", body: JSON.stringify(body), headers: { Cookie: c, "Content-Type": "application/json", Origin: origin } });
type Item = { id: string; title: string; needs: string | null; targetMissing: boolean; reasonLabel: string };
const list = async (t: T, c: string) => ((await (await get(t, c, "")).json()) as { items: Item[] }).items.sort((x, y) => x.title.localeCompare(y.title) || x.reasonLabel.localeCompare(y.reasonLabel));

beforeEach(() => { standinAuth.signedInAs = null; });

async function setup() {
  const t = createTestApp();
  const s = createStore(t.db, t.clock);
  return { t, s, c: await signIn(t) };
}

describe("review queue API", () => {
  it("denies without session, cross-origin and non-JSON writes", async () => {
    const { t, c, s } = await setup();
    expect((await t.request("/api/app/review")).status).toBe(401);
    const d = (await s.createDate({ title: "X", start: "2026-12-01", allDay: true, kind: "event" })).date;
    const it = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "low_confidence", confidence: 0.5 });
    expect((await post(t, c, `/${it.id}/accept`, {}, "https://evil.example")).status).toBe(403);
    const res = await t.request(`/api/app/review/${it.id}/accept`, { method: "POST", body: "{}", headers: { Cookie: c, Origin: "http://localhost", "Content-Type": "text/plain" } });
    expect(res.status).toBe(415);
    expect((await t.request("/api/app/review/count", { headers: { Cookie: c } })).status).toBe(200);
  });

  it("accepts a low-confidence Date: confirmed, visibility kept, leaves the queue", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Studiedag", start: "2026-12-01", allDay: true, kind: "study_day", confidence: 0.4 })).date;
    await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "low_confidence", confidence: 0.4 });
    const [item] = await list(t, c);
    expect(item!.title).toBe("Studiedag");
    expect(((await (await get(t, c, "/count")).json()) as { count: number }).count).toBe(1);
    expect((await post(t, c, `/${item!.id}/accept`, {})).status).toBe(200);
    expect(await list(t, c)).toEqual([]);
    const after = (await s.getDate(d.id))!;
    expect(after.status).toBe("confirmed");
    expect(after.visibility).toBe("cockpit");
    expect((await post(t, c, `/${item!.id}/accept`, {})).status).toBe(404);
  });

  it("edit then accept sets the kid and visibility", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Ouderavond", start: "2026-12-02", allDay: true, kind: "event" })).date;
    await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "unknown_group" });
    const [item] = await list(t, c);
    expect(item!.needs).toBe("kid");
    expect((await post(t, c, `/${item!.id}/accept`, {})).status).toBe(400);
    expect((await list(t, c))).toHaveLength(1);
    expect((await post(t, c, `/${item!.id}/accept`, { edit: { group: "Groep 6B", visibility: "family" } })).status).toBe(200);
    expect(await s.getDate(d.id)).toMatchObject({ kid_id: "loui", visibility: "family", status: "confirmed" });
    expect((await s.getReviewItem(item!.id))!.state).toBe("edited");
  });

  it("rejects unknown groups, unknown kids and unknown fields", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "A", start: "2026-12-02", allDay: true, kind: "event" })).date;
    const card = (await s.createCard({ title: "Kaart", systemKey: "k1" })).card;
    await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "unknown_group" });
    await s.createReviewItem({ targetType: "card", targetId: card.id, reason: "unknown_group" });
    const items = await list(t, c);
    expect((await post(t, c, `/${items[0]!.id}/accept`, { edit: { group: "Nope" } })).status).toBe(400);
    expect((await post(t, c, `/${items[0]!.id}/accept`, { edit: { kidId: "zzz" } })).status).toBe(400);
    expect((await post(t, c, `/${items[0]!.id}/accept`, { edit: { bogus: 1 } })).status).toBe(400);
    expect((await post(t, c, `/${items[1]!.id}/accept`, { edit: { kidId: "zzz" } })).status).toBe(400);
    expect((await post(t, c, `/${items[1]!.id}/accept`, { edit: { due: "morgen", kidId: "loui" } })).status).toBe(400);
    expect((await post(t, c, `/${items[1]!.id}/accept`, { edit: { title: "Nieuw", kidId: "loui", due: "2026-12-05" } })).status).toBe(200);
    expect(await s.getCard(card.id)).toMatchObject({ title: "Nieuw", kid_id: "loui", due: "2026-12-05" });
  });

  it("security audit 2026-12-02: dismissing a monitor note only closes the note, the confirmed Date stays", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Uitje", start: "2026-12-02", allDay: true, kind: "event", status: "confirmed" } as never)).date;
    const note = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "ruisbudget overschreden (family 2026-12)" });
    expect((await post(t, c, `/${note.id}/discard`, {})).status).toBe(200);
    expect((await s.getDate(d.id))!.status).toBe("confirmed");
    expect(await list(t, c)).toEqual([]);
  });
  it("discard creates nothing, keeps title and reason only, rejects the proposed Date", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Geheime titel", start: "2026-12-02", allDay: true, kind: "event" })).date;
    await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "low_confidence" });
    const [item] = await list(t, c);
    const before = (await s.listDates()).length;
    expect((await post(t, c, `/${item!.id}/discard`, {})).status).toBe(200);
    expect((await s.listDates()).length).toBe(before);
    expect(await list(t, c)).toEqual([]);
    expect((await s.getDate(d.id))!.status).toBe("rejected");
    const disc = ((await (await get(t, c, "/discarded")).json()) as { discarded: Record<string, string>[] }).discarded;
    expect(disc).toHaveLength(1);
    expect(Object.keys(disc[0]!).sort()).toEqual(["discardedAt", "reason", "reviewId", "title"]);
    expect(disc[0]).toMatchObject({ title: "Geheime titel", reason: "low_confidence" });
    expect((await post(t, c, `/${item!.id}/discard`, {})).status).toBe(404);
  });

  it("moved: accept with a new date updates the same Date; discard leaves it", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Schoolreisje", start: "2026-12-10", allDay: true, kind: "event", status: "confirmed", visibility: "family" })).date;
    const moved = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "Verplaatst?" });
    expect((await post(t, c, `/${moved.id}/accept`, {})).status).toBe(400);
    expect((await list(t, c))[0]!.needs).toBe("newStart");
    expect((await post(t, c, `/${moved.id}/accept`, { edit: { start: "2026-12-17" } })).status).toBe(200);
    expect(await s.listDates()).toHaveLength(1);
    expect(await s.getDate(d.id)).toMatchObject({ start: "2026-12-17", visibility: "family" });

    const again = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "Verplaatst?" });
    expect((await post(t, c, `/${again.id}/discard`, {})).status).toBe(200);
    expect(await s.getDate(d.id)).toMatchObject({ start: "2026-12-17", status: "confirmed" });
  });

  it("moved test: open untouched system practice cards move with it; done and hand-edited cards stay (HC-36)", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Rekenen", start: "2026-12-20", allDay: true, kind: "test", status: "confirmed" })).date;
    const mk = (title: string, due: string, i: number) => s.createCard({ title, type: "oefenen", due, testDateId: d.id, systemKey: i === 0 ? `triage|oefenen|${d.dedup_key}` : `triage|oefenen|${d.dedup_key}|m${i + 1}` });
    // created "today" per the test clock (2026-11-29): D = 21, fixed offsets
    const a = (await mk("Oefenen: Rekenen", "2026-12-10", 0)).card;
    const b = (await mk("Oefenen: Rekenen", "2026-12-15", 1)).card;
    const e = (await mk("Herhalen: Rekenen", "2026-12-19", 2)).card;
    await s.placeCard(a.id, "done", null);
    await s.updateCard(b.id, { due: "2026-12-16" }); // Dan changed it
    const moved = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "Verplaatst?" });
    expect((await post(t, c, `/${moved.id}/accept`, { edit: { start: "2026-12-27" } })).status).toBe(200);
    expect((await s.getCard(a.id))!.due).toBe("2026-12-10");
    expect((await s.getCard(b.id))!.due).toBe("2026-12-16");
    expect((await s.getCard(e.id))!.due).toBe("2026-12-26");
  });
  it("moved test: all three untouched cards get the new moments", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Rekenen", start: "2026-12-20", allDay: true, kind: "test", status: "confirmed" })).date;
    const ids: string[] = [];
    for (const [i, due] of ["2026-12-10", "2026-12-15", "2026-12-19"].entries()) {
      ids.push((await s.createCard({ title: i < 2 ? "Oefenen: Rekenen" : "Herhalen: Rekenen", type: "oefenen", due, testDateId: d.id, systemKey: i === 0 ? `triage|oefenen|${d.dedup_key}` : `triage|oefenen|${d.dedup_key}|m${i + 1}` })).card.id);
    }
    const moved = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "Verplaatst?" });
    await post(t, c, `/${moved.id}/accept`, { edit: { start: "2026-12-27" } });
    expect(await Promise.all(ids.map(async (id) => (await s.getCard(id))!.due))).toEqual(["2026-12-17", "2026-12-22", "2026-12-26"]);
  });

  it("cancelled: accept removes the Date and closes its other items", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Excursie", start: "2026-12-10", allDay: true, kind: "event", status: "confirmed" })).date;
    const test = (await s.createCard({ title: "Oefen", systemKey: "o1", testDateId: d.id })).card;
    const a = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "Geannuleerd?" });
    await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "low_confidence" });
    expect((await post(t, c, `/${a.id}/accept`, {})).status).toBe(200);
    expect(await s.getDate(d.id)).toBeNull();
    expect((await s.getCard(test.id))!.test_date_id).toBeNull();
    expect(await list(t, c)).toEqual([]);
  });

  it("cancelled discard keeps the Date as it was", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Excursie", start: "2026-12-10", allDay: true, kind: "event", status: "confirmed" })).date;
    const a = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "Geannuleerd?" });
    expect((await post(t, c, `/${a.id}/discard`, {})).status).toBe(200);
    expect((await s.getDate(d.id))!.status).toBe("confirmed");
  });

  it("summary items (no Date yet) need a Date to accept; creates it confirmed", async () => {
    const { t, c, s } = await setup();
    const sum = await s.createSummary({ text: "Studiedag, jaar onduidelijk", kidId: "edial" });
    await s.createReviewItem({ targetType: "summary", targetId: sum.id, reason: "unresolved_date: Studiedag" });
    const [item] = await list(t, c);
    expect(item).toMatchObject({ title: "Studiedag", needs: "date", reasonLabel: "Datum niet te bepalen" });
    expect((await post(t, c, `/${item!.id}/accept`, {})).status).toBe(400);
    expect((await post(t, c, `/${item!.id}/accept`, { edit: { title: "Studiedag", start: "2027-03-05", kind: "study_day" } })).status).toBe(200);
    const dates = await s.listDates();
    expect(dates).toHaveLength(1);
    expect(dates[0]).toMatchObject({ status: "confirmed", kid_id: "edial", visibility: "cockpit", all_day: true });
  });

  it("handles items whose target is gone and summaries with timed dates", async () => {
    const { t, c, s } = await setup();
    await s.createReviewItem({ targetType: "date", targetId: "gone", reason: "low_confidence" });
    await s.createReviewItem({ targetType: "summary", targetId: "gone2", reason: "Verplaatst? (geen Date gevonden): Ouderavond" });
    const items = await list(t, c);
    expect(items.every((i) => i.targetMissing)).toBe(true);
    expect(items.map((i) => i.title).sort()).toEqual(["Ouderavond", "Schoolnieuws"]);
    expect((await post(t, c, `/${items[0]!.id}/accept`, {})).status).toBe(400);
    expect((await post(t, c, `/${items[0]!.id}/discard`, {})).status).toBe(200);
    const sum = await s.createSummary({ text: "x" });
    const r = await s.createReviewItem({ targetType: "summary", targetId: sum.id, reason: "ambiguous" });
    expect((await post(t, c, `/${r.id}/accept`, { edit: { title: "Avond", start: "2027-01-05T18:30:00Z", group: "Groep 1/2B" } })).status).toBe(200);
    expect((await s.listDates())[0]).toMatchObject({ kid_id: "edial", all_day: false });
  });

  it("lists card items and labels other reasons", async () => {
    const { t, c, s } = await setup();
    const card = (await s.createCard({ title: "Kaart", systemKey: "k9", due: "2026-12-05" })).card;
    await s.createReviewItem({ targetType: "card", targetId: card.id, reason: "ambiguous_date" });
    await s.createReviewItem({ targetType: "card", targetId: card.id, reason: "iets anders" });
    const items = await list(t, c);
    expect(items.map((i) => i.reasonLabel)).toEqual(["Datum of jaar onduidelijk", "iets anders"]);
    expect((await post(t, c, `/${items[0]!.id}/accept`, {})).status).toBe(200);
  });

  it("overview review count follows the queue", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "A", start: "2026-12-02", allDay: true, kind: "event" })).date;
    const it = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "low_confidence" });
    const ov = async () => ((await (await t.request("/api/app/views/overview", { headers: { Cookie: c } })).json()) as { reviewCount: number }).reviewCount;
    expect(await ov()).toBe(1);
    await post(t, c, `/${it.id}/discard`, {});
    expect(await ov()).toBe(0);
  });

  it("moved keeps the duration for all-day and timed Dates; card edits need real dates and titles", async () => {
    const { t, c, s } = await setup();
    const a = (await s.createDate({ title: "Kamp", start: "2026-12-10", end: "2026-12-12", allDay: true, kind: "event", status: "confirmed" })).date;
    const b = (await s.createDate({ title: "Avond", start: "2026-12-10T18:00:00Z", end: "2026-12-10T20:30:00Z", kind: "event", status: "confirmed" })).date;
    const ia = await s.createReviewItem({ targetType: "date", targetId: a.id, reason: "Verplaatst?" });
    const ib = await s.createReviewItem({ targetType: "date", targetId: b.id, reason: "Verplaatst?" });
    expect((await post(t, c, `/${ia.id}/accept`, { edit: { start: "2026-12-10T10:00:00Z" } })).status).toBe(400);
    expect((await post(t, c, `/${ia.id}/accept`, { edit: { start: "2026-12-20" } })).status).toBe(200);
    expect((await post(t, c, `/${ib.id}/accept`, { edit: { start: "2026-12-11T19:00:00Z" } })).status).toBe(200);
    expect(await s.getDate(a.id)).toMatchObject({ start: "2026-12-20", end: "2026-12-22", all_day: true });
    expect(await s.getDate(b.id)).toMatchObject({ start: "2026-12-11T19:00:00Z", end: "2026-12-11T21:30:00Z", all_day: false });
    const card = (await s.createCard({ title: "K", systemKey: "kk" })).card;
    const ic = await s.createReviewItem({ targetType: "card", targetId: card.id, reason: "ambiguous_date" });
    expect((await post(t, c, `/${ic.id}/accept`, { edit: { due: "2026-13-45" } })).status).toBe(400);
    expect((await post(t, c, `/${ic.id}/accept`, { edit: { title: "  " } })).status).toBe(400);
  });
});

describe("review entries carry context (HC-32 slice 4)", () => {
  it("shows the target id and the first line of the summary behind a Date", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Ouderavond", start: "2026-12-03", allDay: true, kind: "event" })).date;
    await s.createSummary({ text: "- Uitnodiging ouderavond groep 6B\n- Tweede regel\nWat we ermee deden: 1 Date, 0 Cards, 1 voor controle, 0 verwijderd omdat voorbij.", links: [{ type: "date", id: d.id }] });
    await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "low_confidence", confidence: 0.5 });
    const [item] = ((await (await get(t, c, "")).json()) as { items: { targetId: string; summary: string | null }[] }).items;
    expect(item!.targetId).toBe(d.id);
    expect(item!.summary).toBe("Uitnodiging ouderavond groep 6B");
  });
  it("has no summary line when nothing is linked", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "X", start: "2026-12-01", allDay: true, kind: "event" })).date;
    await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "low_confidence", confidence: 0.5 });
    expect(((await (await get(t, c, "")).json()) as { items: { summary: string | null }[] }).items[0]!.summary).toBeNull();
  });
});

describe("review accept of Goedgekeurd? (HC-53)", () => {
  it("approves the Date", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Extra BSO-opvang", start: "2026-12-21", allDay: true, kind: "event", status: "proposed" })).date;
    const it = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "Goedgekeurd?", confidence: 0.5 });
    expect((await post(t, c, `/${it.id}/accept`, {})).status).toBe(200);
    const got = (await s.getDate(d.id))!;
    expect(got.status).toBe("confirmed");
    expect(got.approved_at).toBeTruthy();
  });
  it("discarding leaves the Date untouched and has a Dutch label", async () => {
    const { t, c, s } = await setup();
    const d = (await s.createDate({ title: "Extra BSO-opvang", start: "2026-12-21", allDay: true, kind: "event", status: "proposed" })).date;
    const it = await s.createReviewItem({ targetType: "date", targetId: d.id, reason: "Goedgekeurd?", confidence: 0.5 });
    expect((await list(t, c))[0]!.reasonLabel).toBe("Goedgekeurd?");
    expect((await post(t, c, `/${it.id}/discard`, {})).status).toBe(200);
    expect((await s.getDate(d.id))!.status).toBe("proposed");
  });
  it("accepting with a changed start (Verplaatst?) clears the approval", async () => {
    const { s } = await setup();
    const d = (await s.createDate({ title: "BSO", start: "2026-12-21", allDay: true, kind: "event", status: "proposed" })).date;
    await s.setDateApproved(d.id, true);
    await s.updateDate(d.id, { start: "2026-12-22" });
    expect(await s.getDate(d.id)).toMatchObject({ status: "confirmed", approved_at: null });
    await s.setDateApproved(d.id, true);
    await s.updateDate(d.id, { title: "BSO nieuw" });
    expect((await s.getDate(d.id))!.approved_at).toBeTruthy();
  });
});
