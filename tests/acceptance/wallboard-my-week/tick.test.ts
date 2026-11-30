// HC-37 slice 3 (PRD wallboard-my-week c7-c10): tick/untick from the wall and what a wall token may change. Route, body and response of the
// tick are behind wallTick() in helpers.ts (not named in the PRD, see questions). Parent-side effects are read through the store.
import { describe, expect, it } from "vitest";
import { cardStatus, date, flat, setup, task, wallSource, wallTick, wallWeek, type S } from "./helpers";

const snapshot = async (s: S) => JSON.stringify([await s.store.listCards(), await s.store.listDates()]);
const tableRows = async (s: S) => {
  const tables: any[] = ((await s.t.db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all()) as any).results ?? [];
  const out: Record<string, string> = {};
  for (const { name } of tables) out[name] = JSON.stringify(((await s.t.db.prepare(`SELECT * FROM "${name}"`).all()) as any).results ?? []);
  return out;
};

describe("HC-37 slice 3: tick and untick", () => {
  it("c7: ticking an open task makes the card done in the parent app, and ticking again reopens it", async () => {
    const s = await setup();
    const id = await task(s, "Tas inpakken", "loui", "2026-12-03", { type: "meenemen" });
    const l = await s.link();
    const on = await wallTick(s, l.token, id, true);
    expect(on.status).toBeLessThan(300);
    expect(await cardStatus(s, id)).toBe("done");
    const w = await wallWeek(s, l.token, { kid: "Loui" });
    expect(flat(w.all)).toMatch(/1\s*\/\s*1\s*klaar/);
    const off = await wallTick(s, l.token, id, false);
    expect(off.status).toBeLessThan(300);
    expect(await cardStatus(s, id)).toBe("open");
  });

  it("c7: every type taak, oefenen and meenemen can be ticked", async () => {
    const s = await setup();
    const l = await s.link();
    for (const type of ["taak", "oefenen", "meenemen"] as const) {
      const id = await task(s, `Kaart ${type}`, "edial", "2026-12-03", { type });
      expect((await wallTick(s, l.token, id, true)).status, type).toBeLessThan(300);
      expect(await cardStatus(s, id), type).toBe("done");
    }
  });

  it("c7: repeating the same request is idempotent", async () => {
    const s = await setup();
    const id = await task(s, "Idempotent", "loui", "2026-12-03");
    const l = await s.link();
    for (let i = 0; i < 2; i++) { expect((await wallTick(s, l.token, id, true)).status).toBeLessThan(300); expect(await cardStatus(s, id)).toBe("done"); }
    for (let i = 0; i < 2; i++) { expect((await wallTick(s, l.token, id, false)).status).toBeLessThan(300); expect(await cardStatus(s, id)).toBe("open"); }
  });

  it("c7: a kid may tick the other kid's task from the same link (accepted risk, undo and log)", async () => {
    const s = await setup();
    const id = await task(s, "Taak van Edial", "edial", "2026-12-03");
    const l = await s.link();
    expect((await wallTick(s, l.token, id, true)).status).toBeLessThan(300);
    expect(await cardStatus(s, id)).toBe("done");
  });

  it("c7: a done card stays visible that week, and the page ticks at once and has an undo (page source)", async () => {
    const src = flat(wallSource());
    expect(src, "the page sends the tick").toMatch(/fetch/);
    expect(src).toContain("Weektaken");
    const s = await setup();
    const id = await task(s, "Blijft zichtbaar", "loui", "2026-12-03");
    const l = await s.link();
    await wallTick(s, l.token, id, true);
    expect(flat((await wallWeek(s, l.token, { kid: "Loui" })).tasks)).toContain("Blijft zichtbaar");
  });
});

describe("HC-37 slice 3: audit log", () => {
  it("c7: every tick is logged with the card id and new state, without the token", async () => {
    const s = await setup();
    const id = await task(s, "Gelogd", "loui", "2026-12-03");
    const l = await s.link();
    const before = await tableRows(s);
    await wallTick(s, l.token, id, true);
    await wallTick(s, l.token, id, false);
    const after = await tableRows(s);
    const changed = Object.keys(after).filter((n) => after[n] !== before[n] && n !== "cards");
    const logged = changed.filter((n) => after[n]!.includes(id));
    expect(logged.length, `a table besides cards that mentions the card id (changed: ${changed.join(",")})`).toBeGreaterThan(0);
    for (const [n, rows] of Object.entries(after)) expect(rows, `token in ${n}`).not.toContain(l.token);
  });
});

describe("HC-37 slice 3: what a wall token may NOT do", () => {
  it("c9: ticks of ineligible cards are rejected with 4xx and change nothing: kid-less, parent card, unknown id", async () => {
    const s = await setup();
    const kidless = await task(s, "Zonder kind", null, "2026-12-03");
    const parent = await task(s, "Facturen", null, "2026-12-03", { owner: "Dan" });
    const l = await s.link();
    const before = await snapshot(s);
    for (const [name, id] of [["kid-less", kidless], ["parent card", parent], ["unknown id", "does-not-exist-123"]] as const) {
      const res = await wallTick(s, l.token, id, true);
      expect(res.status, name).toBeGreaterThanOrEqual(400);
      expect(res.status, name).toBeLessThan(500);
    }
    expect(await snapshot(s)).toBe(before);
  });

  it("c9: the tick cannot carry other fields: title, due, kid, owner and notes stay as they were", async () => {
    const s = await setup();
    const id = await task(s, "Origineel", "loui", "2026-12-03");
    const l = await s.link();
    const before = JSON.stringify(await s.store.getCard(id));
    const res = await wallTick(s, l.token, id, true, { title: "Gehackt", due: "2027-01-01", kidId: s.k.edial, owner: "Dan", notes: "x", column: "done" });
    const after: any = await s.store.getCard(id);
    if (res.status >= 400) expect(JSON.stringify(after)).toBe(before);
    else for (const f of ["title", "due", "kid_id", "owner", "notes", "column"]) expect(after[f], f).toBe(JSON.parse(before)[f]);
  });

  it("c9: with the wall token no create, edit, move or delete works on cards, dates or the link; nothing changes", async () => {
    const s = await setup();
    const id = await task(s, "Beschermd", "loui", "2026-12-03");
    const l = await s.link();
    const dateId = (await date(s, "Beschermde datum", "2026-12-04", "event")).date.id;
    const before = await tableRows(s);
    const h = { authorization: `Bearer ${l.token}`, origin: "http://localhost", "content-type": "application/json" };
    const tries: [string, string, unknown][] = [
      ["POST", "/api/app/cards", { title: "Nieuw", type: "taak" }],
      ["PATCH", `/api/app/cards/${id}`, { title: "Anders", status: "done" }],
      ["PUT", `/api/app/cards/${id}`, { title: "Anders" }],
      ["DELETE", `/api/app/cards/${id}`, undefined],
      ["POST", "/api/app/dates", { title: "Nieuw", start: "2026-12-05", kind: "event" }],
      ["PATCH", `/api/app/dates/${dateId}`, { title: "Anders" }],
      ["POST", "/api/app/wall/link", {}],
      ["DELETE", "/api/app/wall/link", undefined],
      ["POST", "/api/app/schedule", { title: "Nieuw" }],
    ];
    for (const [method, path, body] of tries) {
      const res = await s.t.request(path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
      expect([401, 403, 404, 405], `${method} ${path}`).toContain(res.status);
    }
    expect(await tableRows(s)).toEqual(before);
    expect((await wallTick(s, l.token, id, true)).status, "the one allowed write still works").toBeLessThan(300);
  });

  it("c9: other methods than the tick on the existing wall data route stay forbidden", async () => {
    const s = await setup();
    const id = await task(s, "Voor tick", "loui", "2026-12-03");
    const l = await s.link();
    const before = await snapshot(s);
    for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
      const res = await s.t.request("/api/wall/dates", { method, headers: { authorization: `Bearer ${l.token}`, origin: "http://localhost", "content-type": "application/json" }, body: method === "DELETE" ? undefined : JSON.stringify({ cardId: id, done: true }) });
      expect([401, 403, 404, 405], method).toContain(res.status);
    }
    expect(await snapshot(s)).toBe(before);
    expect((await wallTick(s, l.token, id, true)).status).toBeLessThan(300);
  });
});

describe("HC-37 slice 3: token errors and failure handling", () => {
  it("c10: a revoked, missing or malformed token gets 401 on the tick endpoint and the card does not change", async () => {
    const s = await setup();
    const id = await task(s, "Niet tikken", "loui", "2026-12-03");
    const l = await s.link();
    expect((await wallTick(s, l.token, id, true)).status).toBeLessThan(300);
    await wallTick(s, l.token, id, false);
    expect((await s.revoke()).status).toBeLessThan(300);
    for (const token of [l.token, undefined, "not-a-valid-token-0123456789abcdef", "x"]) {
      const res = await wallTick(s, token, id, true);
      expect(res.status, String(token)).toBe(401);
      expect(await res.text()).not.toContain("Niet tikken");
    }
    expect(await cardStatus(s, id)).toBe("open");
  });

  it("c10: the 'Mijn week' page says 'Deze link werkt niet meer' for a link that no longer works", () => {
    const src = flat(wallSource());
    expect(src).toContain("Mijn week");
    expect(src).toContain("Deze link werkt niet meer");
  });

  it("c8: the page shows 'Opslaan lukte niet, probeer opnieuw' when saving fails and keeps the offline hint", () => {
    const src = flat(wallSource());
    expect(src).toContain("Opslaan lukte niet, probeer opnieuw");
    expect(src).toContain("Offline, laatste gegevens getoond");
  });

  it("c8: a failed tick (here: a rejected one) leaves the card unchanged so the page can restore the tile; nothing is half-saved", async () => {
    const s = await setup();
    const id = await task(s, "Blijft open", "loui", "2026-12-03");
    const l = await s.link();
    const res = await wallTick(s, l.token + "x", id, true);
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(await cardStatus(s, id)).toBe("open");
  });
});
