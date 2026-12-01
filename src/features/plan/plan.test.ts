import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp, TEST_AUTOMATION_TOKEN } from "../../platform/testing";
import { standinAuth } from "../auth/provider";
import { datePieces, localToUtc, templateFor, TEMPLATES, PLAN_TYPES, DEFAULT_LEVEL } from "./domain/plan";

type T = ReturnType<typeof createTestApp>;
const cookieOf = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(name + "="))?.split(";")[0] ?? null;
async function signIn(t: T): Promise<string> {
  standinAuth.signedInAs = "parent-b@example.test";
  const login = await t.request("/auth/login");
  const loc = new URL(login.headers.get("location")!, "http://localhost");
  const cb = await t.request(loc.pathname + loc.search, { headers: { Cookie: cookieOf(login, "__Host-hc_oauth")! } });
  return cookieOf(cb, "__Host-hc_session")!;
}
beforeEach(() => { standinAuth.signedInAs = null; });

async function setup() {
  const t = createTestApp({ now: "2026-11-29T10:00:00Z" });
  const c = await signIn(t);
  const get = (p: string) => t.request(`/api/app/plan${p}`, { headers: { Cookie: c } });
  const post = (p: string, body: unknown, origin = "http://localhost") =>
    t.request(`/api/app/plan${p}`, { method: "POST", body: JSON.stringify(body), headers: { Cookie: c, "Content-Type": "application/json", Origin: origin } });
  const auto = { Authorization: `Bearer ${TEST_AUTOMATION_TOKEN}`, "Content-Type": "application/json" };
  const agetDrafts = async () => ((await (await t.request("/api/automation/v1/drafts", { headers: auto })).json()) as { drafts: { id: string; text: string }[] }).drafts;
  return { t, c, get, post, auto, agetDrafts, s: createStore(t.db, t.clock) };
}

describe("pure helpers", () => {
  it("converts Amsterdam time to UTC across DST", () => {
    expect(localToUtc("2026-12-05", "15:30")).toBe("2026-12-05T14:30:00Z");
    expect(localToUtc("2026-07-05", "15:30")).toBe("2026-07-05T13:30:00Z");
  });
  it("builds all-day and timed pieces, rejects end before start", () => {
    expect(datePieces({ date: "2026-12-05" })).toEqual({ start: "2026-12-05", end: null, allDay: true });
    expect(datePieces({ date: "2026-12-05", endDate: "2026-12-07" })).toEqual({ start: "2026-12-05", end: "2026-12-07", allDay: true });
    expect(datePieces({ date: "2026-12-05", time: "10:00", endTime: "11:00" })).toEqual({ start: "2026-12-05T09:00:00Z", end: "2026-12-05T10:00:00Z", allDay: false });
    expect(datePieces({ date: "2026-12-05", endDate: "2026-12-06", time: "10:00" }).end).toBe("2026-12-06T09:00:00Z");
    expect(() => datePieces({ date: "2026-12-05", endDate: "2026-12-01" })).toThrow();
  });
  it("templates fill the title and count back from the date; every type has a default level", () => {
    const cards = templateFor("toets", "Rekenen", "2026-12-20", "Unassigned", "2026-11-30");
    expect(cards).toEqual([
      { title: "Oefenen: Rekenen", type: "oefenen", owner: "Unassigned", due: "2026-12-10" },
      { title: "Oefenen: Rekenen", type: "oefenen", owner: "Unassigned", due: "2026-12-15" },
      { title: "Herhalen: Rekenen", type: "oefenen", owner: "Unassigned", due: "2026-12-19" },
    ]);
    expect(templateFor("toets", "Rekenen", "2026-12-07", "Unassigned", "2026-11-30").map((c) => c.due)).toEqual(["2026-11-30", "2026-12-03", "2026-12-06"]);
    expect(templateFor("toets", "Rekenen", "2026-11-30", "Unassigned", "2026-11-30")).toEqual([]);
    expect(templateFor("verjaardag", "Opa", "2026-12-10")).toHaveLength(2);
    for (const t of PLAN_TYPES) { expect(DEFAULT_LEVEL[t]).toBeTruthy(); expect(TEMPLATES[t]).toBeDefined(); }
  });
});

describe("plan API (app zone)", () => {
  it("denies without session, cross-origin and non-JSON writes", async () => {
    const { t, c, post } = await setup();
    expect((await t.request("/api/app/plan/options")).status).toBe(401);
    expect((await post("", {}, "https://evil.example")).status).toBe(403);
    const res = await t.request("/api/app/plan", { method: "POST", body: "{}", headers: { Cookie: c, Origin: "http://localhost", "Content-Type": "text/plain" } });
    expect(res.status).toBe(415);
  });

  it("serves options and template prefill", async () => {
    const { get } = await setup();
    const o = (await (await get("/options")).json()) as { me: string; today: string; types: { id: string; level: string }[]; kids: unknown[] };
    expect(o.me).toBe("Partner");
    expect(o.today).toBe("2026-11-29");
    expect(o.types.find((x) => x.id === "verjaardag")!.level).toBe("family");
    expect(o.kids.length).toBe(2);
    const tpl = (await (await get("/template?type=verjaardag&date=2026-12-10&title=Opa")).json()) as { cards: { title: string }[] };
    expect(tpl.cards[0]!.title).toBe("Cadeau kopen voor Opa");
    expect((await get("/template?type=nope&date=2026-12-10")).status).toBe(400);
  });

  it("saves a Date for a child straight to the store, with source plan and default level", async () => {
    const { post, s } = await setup();
    const r = await post("", { title: "Toets rekenen", date: "2026-12-10", who: "child", kidId: "loui", type: "toets", cards: [{ title: "Oefenen", owner: "Dan", type: "oefenen" }] });
    expect(r.status).toBe(201);
    const { dateId, cardIds } = (await r.json()) as { dateId: string; cardIds: string[] };
    const d = (await s.getDate(dateId))!;
    expect([d.status, d.kind, d.kid_id, d.visibility, d.all_day]).toEqual(["confirmed", "test", "loui", "cockpit", true]);
    expect(await s.sourceLinks("date", dateId)).toMatchObject([{ kind: "plan" }]);
    const card = (await s.getCard(cardIds[0]!))!;
    expect([card.owner, card.type, card.test_date_id, card.kid_id, card.due, card.status]).toEqual(["Dan", "oefenen", dateId, "loui", "2026-12-10", "open"]);
  });

  it("a verjaardag for the family lands on the family level with a timed start; a parent card defaults to me", async () => {
    const { post, s } = await setup();
    const r = await post("", { title: "Verjaardag Opa", date: "2026-12-12", time: "14:00", who: "parent", type: "verjaardag", cards: [{ title: "Cadeau" }] });
    const { dateId, cardIds } = (await r.json()) as { dateId: string; cardIds: string[] };
    const d = (await s.getDate(dateId))!;
    expect([d.visibility, d.start, d.all_day, d.kind]).toEqual(["family", "2026-12-12T13:00:00Z", false, "birthday"]);
    expect((await s.getCard(cardIds[0]!))!.owner).toBe("Partner");
  });

  it("rejects invalid input, child without kid, unknown project; refuses duplicates with 409", async () => {
    const { post } = await setup();
    expect((await post("", { title: "", date: "2026-12-10", who: "family", type: "anders" })).status).toBe(400);
    expect((await post("", { title: "X", date: "2026-13-40", who: "family", type: "anders" })).status).toBe(400);
    expect((await post("", { title: "X", date: "2026-12-10", who: "child", type: "anders" })).status).toBe(400);
    expect((await post("", { title: "X", date: "2026-12-10", who: "family", kidId: "loui", type: "anders" })).status).toBe(400);
    expect((await post("", { title: "X", date: "2026-12-10", who: "child", kidId: "zzz", type: "anders" })).status).toBe(400);
    expect((await post("", { title: "X", date: "2026-12-10", endDate: "2026-12-01", who: "family", type: "anders" })).status).toBe(400);
    expect((await post("", { title: "X", date: "2026-12-10", who: "family", type: "anders", projectId: "nope" })).status).toBe(400);
    expect((await post("", { title: "X", date: "2026-12-10", who: "family", type: "anders", extra: 1 })).status).toBe(400);
    expect((await post("", { title: "Uitje", date: "2026-12-10", who: "family", type: "uitje" })).status).toBe(201);
    expect((await post("", { title: "Uitje", date: "2026-12-10", who: "family", type: "uitje" })).status).toBe(409);
  });

  it("projects group cards, also when saving a plan", async () => {
    const { post, get } = await setup();
    const pr = (await (await post("/projects", { name: "Kamp" })).json()) as { id: string };
    expect((await post("/projects", { name: "kamp" })).status).toBe(400);
    expect((await post("/projects", { name: " " })).status).toBe(400);
    const r = (await (await post("", { title: "Kamp dag 1", date: "2026-12-20", who: "family", type: "uitje", projectId: pr.id, cards: [{ title: "Slaapzak" }] })).json()) as { cardIds: string[] };
    expect((await post(`/projects/${pr.id}/cards`, { cardIds: [] })).status).toBe(400);
    expect((await post(`/projects/${pr.id}/cards`, { cardIds: ["nope"] })).status).toBe(404);
    expect((await post("/projects/none/cards", { cardIds: r.cardIds })).status).toBe(404);
    const second = (await (await post("", { title: "Los", date: "2026-12-21", who: "family", type: "anders", cards: [{ title: "Tent" }] })).json()) as { cardIds: string[] };
    expect((await post(`/projects/${pr.id}/cards`, { cardIds: second.cardIds })).status).toBe(200);
    const list = (await (await get("/projects")).json()) as { projects: { name: string; cardIds: string[] }[] };
    expect(list.projects[0]!.name).toBe("Kamp");
    expect(list.projects[0]!.cardIds.length).toBe(2);
  });
});

describe("undo of a + Plan save (HC-32)", () => {
  const body = { title: "Verjaardag oma Riet", date: "2026-12-12", who: "family", type: "verjaardag", cards: [{ title: "Cadeau" }, { title: "Kaart" }] };
  it("removes the Date and the prep cards of that save, and nothing else", async () => {
    const { post, s } = await setup();
    const other = (await (await post("", { title: "Los", date: "2026-12-21", who: "family", type: "anders", cards: [{ title: "Tent" }] })).json()) as { dateId: string; cardIds: string[] };
    const mine = (await (await post("", body)).json()) as { dateId: string; cardIds: string[] };
    const r = await post("/undo", { dateId: mine.dateId });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, cards: 2 });
    expect(await s.getDate(mine.dateId)).toBeNull();
    for (const id of mine.cardIds) expect(await s.getCard(id)).toBeNull();
    expect(await s.sourceLinks("date", mine.dateId)).toEqual([]);
    expect(await s.getDate(other.dateId)).not.toBeNull();
    expect(await s.getCard(other.cardIds[0]!)).not.toBeNull();
    expect((await post("/undo", { dateId: mine.dateId })).status).toBe(404); // already gone
  });
  it("keeps an open possible_duplicate review item that points at the undone Date (HC-55)", async () => {
    const { post, s } = await setup();
    const mine = (await (await post("", body)).json()) as { dateId: string };
    await s.createReviewItem({ targetType: "date", targetId: mine.dateId, reason: "possible_duplicate" });
    await s.createReviewItem({ targetType: "date", targetId: mine.dateId, reason: "low_confidence" });
    expect((await post("/undo", { dateId: mine.dateId })).status).toBe(200);
    expect((await s.listReviewItems("open")).map((r) => r.reason)).toEqual(["possible_duplicate"]);
  });
  it("a toets prefilled with three cards: template route squeezes, undo removes all three (HC-36)", async () => {
    const { get, post, s } = await setup();
    const tpl = (await (await get("/template?type=toets&date=2026-12-20&title=Rekenen")).json()) as { cards: { title: string; due: string; type: string; owner: string }[] };
    expect(tpl.cards.map((c) => [c.title, c.due])).toEqual([["Oefenen: Rekenen", "2026-12-10"], ["Oefenen: Rekenen", "2026-12-15"], ["Herhalen: Rekenen", "2026-12-19"]]);
    const near = (await (await get("/template?type=toets&date=2026-11-30&title=Rekenen")).json()) as { cards: { due: string }[] };
    expect(near.cards.map((c) => c.due)).toEqual(["2026-11-29"]); // today is 2026-11-29: one card, today
    const r = (await (await post("", { title: "Rekenen", date: "2026-12-20", who: "child", kidId: "loui", type: "toets", cards: tpl.cards })).json()) as { dateId: string; cardIds: string[] };
    expect(r.cardIds).toHaveLength(3);
    expect((await s.listCards()).every((c) => c.test_date_id === r.dateId)).toBe(true);
    const u = await post("/undo", { dateId: r.dateId });
    expect(await u.json()).toEqual({ ok: true, cards: 3 });
    expect(await s.listCards()).toEqual([]);
  });
  it("also removes the cards from a project and untangles a toets", async () => {
    const { post, s } = await setup();
    const pr = (await (await post("/projects", { name: "Kamp" })).json()) as { id: string };
    const r = (await (await post("", { title: "Kamp", date: "2026-12-20", who: "family", type: "uitje", projectId: pr.id, cards: [{ title: "Slaapzak" }] })).json()) as { dateId: string; cardIds: string[] };
    expect((await post("/undo", { dateId: r.dateId })).status).toBe(200);
    expect(await s.getCard(r.cardIds[0]!)).toBeNull();
  });
  it("refuses the whole undo (409, nothing deleted) when a prep card was ticked, reassigned or edited since the save", async () => {
    const { post, s } = await setup();
    for (const change of [
      (id: string) => s.updateCard(id, { column: "done" }),
      (id: string) => s.updateCard(id, { owner: "Dan" }),
      (id: string) => s.updateCard(id, { title: "Ander cadeau" }),
      (id: string) => s.updateCard(id, { notes: "bel oma" }),
    ]) {
      const r = (await (await post("", { ...body, title: `Verjaardag ${Math.random()}` })).json()) as { dateId: string; cardIds: string[] };
      await change(r.cardIds[0]!);
      const u = await post("/undo", { dateId: r.dateId });
      expect(u.status).toBe(409);
      expect(await s.getDate(r.dateId)).not.toBeNull();
      for (const id of r.cardIds) expect(await s.getCard(id)).not.toBeNull();
    }
  });
  it("refuses undo once a calendar event exists for the Date, and cleans review items of what it deletes", async () => {
    const { post, s, t } = await setup();
    const r = (await (await post("", body)).json()) as { dateId: string; cardIds: string[] };
    await s.createReviewItem({ targetType: "card", targetId: r.cardIds[0]!, reason: "unknown_group" });
    await t.db.prepare("INSERT INTO calendar_events (target, item_key, date_id, state, budget_key, updated_at) VALUES ('t', ?, ?, 'sent', 'b', 'x')").bind(r.dateId, r.dateId).run();
    expect((await post("/undo", { dateId: r.dateId })).status).toBe(409);
    expect(await s.getDate(r.dateId)).not.toBeNull();
    await t.db.prepare("DELETE FROM calendar_events").run();
    expect((await post("/undo", { dateId: r.dateId })).status).toBe(200);
    expect(await s.listReviewItems()).toEqual([]);
  });
  it("leaves nothing half deleted when a statement of the undo fails (one batch)", async () => {
    const { post, s, t } = await setup();
    const r = (await (await post("", body)).json()) as { dateId: string; cardIds: string[] };
    await t.db.prepare("CREATE TRIGGER boom BEFORE DELETE ON dates BEGIN SELECT RAISE(ABORT, 'boom'); END").run();
    await expect(post("/undo", { dateId: r.dateId })).resolves.toBeDefined();
    expect(await s.getDate(r.dateId)).not.toBeNull();
    for (const id of r.cardIds) expect(await s.getCard(id)).not.toBeNull();
    expect((await s.sourceLinks("date", r.dateId)).length).toBe(1);
  });
  it("does not claim a Date that already existed: a duplicate plan save adds no plan link, so undo cannot delete it", async () => {
    const { post, s } = await setup();
    const mail = await s.createDate({ title: "Verjaardag oma Riet", start: "2026-12-12", end: null, allDay: true, kind: "birthday", kidId: null, visibility: "family", status: "confirmed", source: { kind: "mail", ref: "m1" } });
    expect((await post("", body)).status).toBe(409);
    expect((await s.sourceLinks("date", mail.date.id)).map((l) => l.kind)).toEqual(["mail"]);
    expect((await post("/undo", { dateId: mail.date.id })).status).toBe(404);
    expect(await s.getDate(mail.date.id)).not.toBeNull();
  });
  it("refuses a Date that did not come from + Plan, a draft proposal, an unknown id, bad input and a save that is too old", async () => {
    const { post, s, t, c } = await setup();
    const manual = await s.createDate({ title: "Studiedag", start: "2026-12-14", end: null, allDay: true, kind: "study_day", kidId: null, visibility: "family", status: "confirmed", source: { kind: "mail", ref: "m1" } });
    expect((await post("/undo", { dateId: manual.date.id })).status).toBe(404);
    expect(await s.getDate(manual.date.id)).not.toBeNull();
    const proposal = await s.createDate({ title: "Cadeau oma", start: "2026-12-15", end: null, allDay: true, kind: "event", kidId: null, visibility: "cockpit", status: "proposed", source: { kind: "plan", ref: "draft:d1" } });
    expect((await post("/undo", { dateId: proposal.date.id })).status).toBe(404);
    expect((await post("/undo", { dateId: "nope" })).status).toBe(404);
    expect((await post("/undo", {})).status).toBe(400);
    expect((await post("/undo", { dateId: "x", extra: 1 })).status).toBe(400);
    const old = (await (await post("", body)).json()) as { dateId: string };
    t.clock.set("2026-11-29T10:16:00Z");
    expect((await post("/undo", { dateId: old.dateId })).status).toBe(404);
    expect(await s.getDate(old.dateId)).not.toBeNull();
    expect((await t.request("/api/app/plan/undo", { method: "POST", body: JSON.stringify({ dateId: old.dateId }), headers: { "Content-Type": "application/json", Origin: "http://localhost" } })).status).toBe(401);
    void c;
  });
});

describe("drafts and the triage run", () => {
  it("a free-text draft is not a Date, reaches the next run, and becomes a review item", async () => {
    const { post, get, s, t, auto, agetDrafts } = await setup();
    expect((await post("/drafts", { text: "   " })).status).toBe(400);
    expect((await post("/drafts", { nope: 1 })).status).toBe(400);
    const { id } = (await (await post("/drafts", { text: "iets met oma en een cadeau" })).json()) as { id: string };
    expect(await s.listDates()).toEqual([]);
    expect(((await (await get("/drafts")).json()) as { drafts: unknown[] }).drafts).toHaveLength(1);

    expect((await t.request("/api/automation/v1/drafts")).status).toBe(401);
    expect(await agetDrafts()).toEqual([{ id, text: "iets met oma en een cadeau" }]);

    const prop = (body: unknown, did = id) => t.request(`/api/automation/v1/drafts/${did}/proposal`, { method: "POST", headers: auto, body: JSON.stringify(body) });
    expect((await prop({ title: "", date: "2026-12-05" })).status).toBe(400);
    expect((await prop({ title: "X", date: "2026-12-05", endDate: "2026-12-01" })).status).toBe(400);
    expect((await prop({ title: "X", date: "2026-12-05" }, "nope")).status).toBe(404);
    const ok = await prop({ title: "Cadeau oma", date: "2026-12-05", time: "10:00", kind: "birthday", kidId: "loui", confidence: 0.6 });
    expect(ok.status).toBe(201);
    const { reviewId } = (await ok.json()) as { reviewId: string };
    expect(await agetDrafts()).toEqual([]);
    const d = (await s.listDates())[0]!;
    expect([d.status, d.start, d.visibility]).toEqual(["proposed", "2026-12-05T09:00:00Z", "cockpit"]);
    const review = (await s.listReviewItems("open")).find((r) => r.id === reviewId)!;
    expect(review.target_id).toBe(d.id);
    // The review queue accepts it (pre-filled form, editable).
    const c = await signIn(t);
    const acc = await t.request(`/api/app/review/${reviewId}/accept`, { method: "POST", headers: { Cookie: c, Origin: "http://localhost", "Content-Type": "application/json" }, body: JSON.stringify({ edit: { title: "Cadeau voor oma" } }) });
    expect(acc.status).toBe(200);
    expect((await s.getDate(d.id))!.status).toBe("confirmed");
    expect((await prop({ title: "X", date: "2026-12-05" })).status).toBe(404);
  });

  it("a duplicate proposal closes the draft without a review item; discard works once", async () => {
    const { post, s, t, auto } = await setup();
    await s.createDate({ title: "Cadeau oma", start: "2026-12-05", allDay: true, kind: "event", status: "confirmed" });
    const { id } = (await (await post("/drafts", { text: "cadeau oma" })).json()) as { id: string };
    const r = await t.request(`/api/automation/v1/drafts/${id}/proposal`, { method: "POST", headers: auto, body: JSON.stringify({ title: "Cadeau oma", date: "2026-12-05" }) });
    expect(await r.json()).toEqual({ outcome: "duplicate" });
    expect(await s.listReviewItems("open")).toEqual([]);
    const d2 = (await (await post("/drafts", { text: "weg" })).json()) as { id: string };
    expect((await post(`/drafts/${d2.id}/discard`, {})).status).toBe(200);
    expect((await post(`/drafts/${d2.id}/discard`, {})).status).toBe(404);
  });
});

describe("notes on a planned Date (HC-35)", () => {
  it("stores optional plain-text notes, defaults to empty, caps at 1000, and keeps the text as text", async () => {
    const { post, s } = await setup();
    const note = "Bron: https://www.rijksmuseum.nl/nl <b>x</b>";
    const r = (await (await post("", { title: "Rijksmuseum", date: "2026-12-12", who: "family", type: "uitje", notes: `  ${note}  ` })).json()) as { dateId: string };
    expect((await s.getDate(r.dateId))!.notes).toBe(note);
    const r2 = (await (await post("", { title: "Zonder notitie", date: "2026-12-13", who: "family", type: "uitje" })).json()) as { dateId: string };
    expect((await s.getDate(r2.dateId))!.notes).toBe("");
    expect((await post("", { title: "Te lang", date: "2026-12-14", who: "family", type: "uitje", notes: "x".repeat(1001) })).status).toBe(400);
    expect((await post("", { title: "Max", date: "2026-12-15", who: "family", type: "uitje", notes: "x".repeat(1000) })).status).toBe(201);
  });
});
