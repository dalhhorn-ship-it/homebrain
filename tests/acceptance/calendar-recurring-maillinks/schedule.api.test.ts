// HC-28 slice 1 (PRD calendar-recurring-maillinks): Schema data + API. GET|POST /api/app/schedule, PUT|DELETE /api/app/schedule/:id.
// Not locked (manifest questions): JSON field names/casing, kid as id or name, how an exception period is sent (c27), what DELETE does.
// Manual: Schema screen add/edit/end/grouping/"doorlopend"/"t/m" labels (c7).
import { describe, expect, it } from "vitest";
import { createEntry, entriesOf, listSchedule, setup, shapedBody } from "./helpers";

const text = (e: any) => JSON.stringify(e);
const find = (list: any[], title: string) => list.find((e) => text(e).includes(title));

describe("HC-28 Schema API", () => {
  it("c5: the migration seeds BSO Hoenstraat, BSO CompaNanny, Karate (Loui) and Judo (Edial) with the PRD values", async () => {
    const s = await setup();
    const res = await s.get("/api/app/schedule");
    expect(res.status).toBe(200);
    const list = entriesOf(await res.json());
    expect(list.length).toBeGreaterThanOrEqual(4);
    const bso1 = find(list, "BSO Hoenstraat"), bso2 = find(list, "BSO CompaNanny"), karate = find(list, "Karate"), judo = find(list, "Judo");
    for (const e of [bso1, bso2, karate, judo]) { expect(e).toBeTruthy(); expect(text(e)).toContain("2026-11-30"); }
    expect(text(bso1)).toMatch(/middag/); expect(text(bso2)).toMatch(/middag/);
    const wd = (e: any) => Object.entries(e).find(([k]) => /weekday/i.test(k))?.[1];
    expect([wd(bso1), wd(bso2), wd(karate), wd(judo)]).toEqual([1, 3, 6, 6]);
    for (const e of [karate, judo]) { expect(text(e)).toContain("09:45"); expect(text(e)).toContain("10:45"); }
    expect(text(judo)).toContain("2027-02-27");
    expect(text(karate)).not.toContain("2027-02-27");
    expect(text(karate)).toMatch(new RegExp(`${s.k.loui}|Loui`)); expect(text(judo)).toMatch(new RegExp(`${s.k.edial}|Edial`));
  });

  it("c6: a signed-in parent can create and update an entry and it is listed; no session gets 401; invalid input gets 400 and stores nothing", async () => {
    const s = await setup();
    const before = (await listSchedule(s)).length;
    const base = { kid: s.k.loui, title: "Zwemles", weekday: 4, start: "16:00", end: "17:00", from: "2026-12-01" };
    const made = await createEntry(s, base);
    expect(made.status).toBeGreaterThanOrEqual(200); expect(made.status).toBeLessThan(300);
    expect(made.id, "create returns the id").toBeTruthy();
    expect((await listSchedule(s)).length).toBe(before + 1);
    const put = await s.send("PUT", `/api/app/schedule/${made.id}`, shapedBody(s, { ...base, title: "Zwemles woensdag", weekday: 3 }));
    expect(put.status).toBeGreaterThanOrEqual(200); expect(put.status).toBeLessThan(300);
    const after = await listSchedule(s);
    expect(find(after, "Zwemles woensdag")).toBeTruthy(); expect(find(after, "Zwemles\"")).toBeFalsy();
    expect(after.length).toBe(before + 1);

    expect((await s.t.request("/api/app/schedule")).status).toBe(401);
    expect((await s.t.request("/api/app/schedule", { method: "POST", headers: { origin: "http://localhost", "content-type": "application/json" }, body: JSON.stringify(shapedBody(s, base)) })).status).toBe(401);

    const bad: [string, any][] = [
      ["no time and no day part", { ...base, start: undefined, end: undefined }],
      ["both time and day part", { ...base, dayPart: "middag" }],
      ["until before from", { ...base, until: "2026-11-01" }],
      ["unknown kid", { ...base, kid: "no-such-kid" }],
      ["weekday 0", { ...base, weekday: 0 }],
      ["weekday 8", { ...base, weekday: 8 }],
    ];
    for (const [why, spec] of bad) {
      const body = shapedBody(s, { ...base, ...spec });
      const res = await s.send("POST", "/api/app/schedule", body);
      expect(res.status, why).toBe(400);
    }
    expect((await listSchedule(s)).length).toBe(before + 1);
  });

  it("c6: a day-part entry (ochtend, middag, hele dag) is accepted", async () => {
    const s = await setup();
    // HC-35 c3 (migration 0023 seeds 10 School entries): count relative to what is seeded instead of an absolute 7
    const before = (await listSchedule(s)).length;
    for (const [i, part] of ["ochtend", "middag", "hele dag"].entries()) {
      const r = await createEntry(s, { kid: s.k.edial, title: `Deel ${i}`, weekday: 2, dayPart: part, from: "2026-12-01" });
      expect(r.status, part).toBeLessThan(300); expect(r.status).toBeGreaterThanOrEqual(200);
    }
    expect((await listSchedule(s)).length).toBe(before + 3);
  });

  it("c7: ending an entry (valid_until set through PUT) is reflected in the list on reload", async () => {
    const s = await setup();
    const base = { kid: s.k.loui, title: "Schaken", weekday: 5, start: "15:00", end: "16:00", from: "2026-12-01" };
    const made = await createEntry(s, base);
    const put = await s.send("PUT", `/api/app/schedule/${made.id}`, shapedBody(s, { ...base, until: "2026-12-18" }));
    expect(put.status).toBeLessThan(300); expect(put.status).toBeGreaterThanOrEqual(200);
    expect(text(find(await listSchedule(s), "Schaken"))).toContain("2026-12-18");
  });
});
