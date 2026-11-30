// Saturday weekmail job (HC-37 slice B, AC 18-23): queue, at-most-once via the outbox row, Dan only, kill switches.
import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { runDigest } from "../digest/server";
import { runWeekmail } from "./server";

const TOKEN = "m".repeat(40);
const DAN = "parent-a@example.test";
const PARTNER = "parent-b@example.test";
// Saturday 5 December 2026, CET (UTC+1): local 07:00 is 06:00 UTC (first tick, no jitter).
const SLOT = "2026-12-05T06:00:00Z";

function setup(now = SLOT, env: Record<string, string> = {}) {
  const t = createTestApp({ now, env: { DELIVERY_TOKEN: TOKEN, ...env } as never });
  const ctx = () => ({ env: t.env, db: t.db, clock: t.clock });
  const call = (path: string, body: unknown) =>
    Promise.resolve(t.request(`/api/delivery/v1${path}`, { method: "POST", headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(body) }));
  const claim = async () => ((await (await call("/outbox/claim", { limit: 20 })).json()) as { items: { id: string; idemKey: string; payload: { to: string; subject: string; text: string; html: string } }[] }).items;
  const deliver = async (o: { ack?: boolean; fail?: boolean } = {}) => {
    const items = await claim();
    for (const i of items) {
      if (o.ack === false) continue;
      await call(`/outbox/${i.id}/ack`, { idemKey: i.idemKey, result: o.fail ? "failed" : "done", code: o.fail ? "send_error" : undefined, externalId: o.fail ? undefined : `m-${i.id}`, echo: { to: i.payload.to } });
    }
    return items.map((i) => i.payload);
  };
  const rows = async () => (await t.db.prepare("SELECT target, item_key, state FROM deliveries ORDER BY created_at, rowid").all<{ target: string; item_key: string; state: string }>()).results;
  return { t, ctx, claim, deliver, rows, store: createStore(t.db, t.clock) };
}

describe("runWeekmail", () => {
  it("queues exactly one mail to Dan inside the slot, for the coming Monday to Sunday, one section per kid", async () => {
    const s = setup();
    const loui = (await s.store.kids()).find((k) => k.name === "Loui")!;
    await s.store.createCard({ title: "Deze week", type: "taak", kidId: loui.id, due: "2026-12-04" });
    await s.store.createCard({ title: "Volgende week", type: "oefenen", kidId: loui.id, due: "2026-12-09" });
    expect(await runWeekmail(s.ctx())).toBe(1);
    expect(await s.rows()).toEqual([{ target: "weekmail:2026-12-07", item_key: DAN, state: "pending" }]);
    const [m] = await s.deliver();
    expect(m!.to).toBe(DAN);
    expect(m!.subject).toBe("Week 50: 7 t/m 13 december");
    expect(m!.html.match(/Mijn week &ndash; /g)).toHaveLength(2);
    expect(m!.text).toContain("Volgende week");
    expect(m!.text).toContain("[ ] Deze week (te laat)"); // open and overdue on the Saturday: shown by the wall rule
    expect(m!.html).not.toContain(PARTNER);
    const runs = (await s.store.listRunReports()).filter((r) => r.automation === "weekmail");
    expect(runs).toHaveLength(1);
    expect(runs[0]!.status).toBe("ok");
    expect(runs[0]!.finished_at).toBeTruthy();
  });

  it("does nothing before the slot, after it, or on other days", async () => {
    for (const at of ["2026-12-05T05:59:00Z", "2026-12-05T07:00:00Z", "2026-12-04T06:30:00Z", "2026-12-06T06:30:00Z", "2026-12-07T06:30:00Z"]) {
      const s = setup(at);
      expect(await runWeekmail(s.ctx()), at).toBe(0);
      expect(await s.rows()).toEqual([]);
    }
  });

  it("at most one mail per week: a second run, a retry in the same hour and a delivered mail all queue nothing", async () => {
    const s = setup();
    expect(await runWeekmail(s.ctx())).toBe(1);
    s.t.clock.set(`2026-12-05T06:59:00Z`);
    expect(await runWeekmail(s.ctx())).toBe(0); // still waiting in the outbox
    expect(await s.deliver()).toHaveLength(1);
    expect(await runWeekmail(s.ctx())).toBe(0);
    expect(await s.deliver()).toHaveLength(0);
    expect((await s.rows()).filter((r) => r.state !== "superseded")).toHaveLength(1);
  });

  it("an uncertain item (lost ack) is never re-queued, a failed one may be", async () => {
    const s = setup();
    await runWeekmail(s.ctx());
    await s.deliver({ ack: false }); // claimed, no ack
    s.t.clock.set("2026-12-05T06:59:00Z");
    await s.t.db.prepare("UPDATE deliveries SET lease_until = '2026-12-05T06:00:00.000Z'").run(); // the 15 minute lease ran out
    expect(await runWeekmail(s.ctx())).toBe(0);
    expect((await s.rows())[0]!.state).toBe("uncertain");
    // failed (the run refused before sending) may be queued again
    const f = setup();
    await runWeekmail(f.ctx());
    await f.deliver({ fail: true });
    expect((await f.rows())[0]!.state).toBe("uncertain"); // a failed ack without a pre-send code is uncertain: never resent
    const g = setup();
    await runWeekmail(g.ctx());
    await g.t.db.prepare("UPDATE deliveries SET state = 'failed'").run();
    expect(await runWeekmail(g.ctx())).toBe(1);
  });

  it("goes to Dan only: without a Dan in PARENTS it refuses inside the slot and sends nothing", async () => {
    const onlyPartner = JSON.stringify([{ email: PARTNER, owner: "Partner" }]);
    const s = setup(SLOT, { PARENTS: onlyPartner });
    await expect(runWeekmail(s.ctx())).rejects.toThrow(/Dan/);
    expect(await s.rows()).toEqual([]);
    const off = setup("2026-12-04T10:00:00Z", { PARENTS: onlyPartner });
    expect(await runWeekmail(off.ctx())).toBe(0); // outside the slot there is no noise
    const none = setup(SLOT, { PARENTS: "" });
    await expect(runWeekmail(none.ctx())).rejects.toThrow();
    const both = setup();
    await runWeekmail(both.ctx());
    expect((await both.rows()).map((r) => r.item_key)).toEqual([DAN]);
  });

  it("PAUSED=weekmail queues no weekmail but the digest still goes; PAUSED=digest does not stop the weekmail", async () => {
    const w = setup(SLOT, { PAUSED: "weekmail" });
    expect(await runWeekmail(w.ctx())).toBe(0);
    expect(await w.rows()).toEqual([]);
    w.t.clock.set("2026-12-06T06:00:00Z"); // Sunday 07:00
    expect(await runDigest(w.ctx())).toBe(2);
    const d = setup(SLOT, { PAUSED: "digest" });
    expect(await runWeekmail(d.ctx())).toBe(1);
    d.t.clock.set("2026-12-06T06:00:00Z");
    expect(await runDigest(d.ctx())).toBe(0);
  });

  it("the outbox claim hides only the paused kind of mail", async () => {
    const both = async (paused: string) => {
      const s = setup(SLOT, { PAUSED: paused });
      const ctx = { env: { ...s.t.env, PAUSED: "" }, db: s.t.db, clock: s.t.clock }; // queue with nothing paused
      await runWeekmail(ctx);
      s.t.clock.set("2026-12-06T06:00:00Z");
      await runDigest(ctx);
      return (await s.claim()).map((i) => i.payload.subject.startsWith("Week 50") ? "weekmail" : "digest").sort();
    };
    expect(await both("")).toEqual(["digest", "digest", "weekmail"]);
    expect(await both("digest")).toEqual(["weekmail"]);
    expect(await both("weekmail")).toEqual(["digest", "digest"]);
    expect(await both("digest,weekmail")).toEqual([]);
  });
});

describe("HC-38 settings in the mails", () => {
  const flip = (s: ReturnType<typeof setup>, cal: string, kind: string, en: number) =>
    s.t.db.prepare("INSERT INTO calendar_settings (calendar, kind, enabled, updated_at) VALUES (?, ?, ?, 'x') ON CONFLICT (calendar, kind) DO UPDATE SET enabled = excluded.enabled").bind(cal, kind, en).run();
  const seed = async (s: ReturnType<typeof setup>) => {
    const loui = (await s.store.kids()).find((k) => k.name === "Loui")!;
    await s.store.createDate({ title: "Toets breuken", start: "2026-12-09", allDay: true, kind: "test", visibility: "family", status: "confirmed", kidId: loui.id } as never);
    await s.store.createCard({ title: "Oefen tafels", type: "oefenen", kidId: loui.id, due: "2026-12-09" });
  };
  it("defaults: the Saturday mail shows the test and the practice card", async () => {
    const s = setup(); await seed(s);
    await runWeekmail(s.ctx());
    const [m] = await s.deliver();
    expect(m!.text).toContain("Toets breuken"); expect(m!.text).toContain("Oefen tafels");
  });
  it("Weekmail off for Toetsen and Oefenen hides them from the Saturday mail", async () => {
    const s = setup(); await seed(s); await flip(s, "weekmail", "test", 0); await flip(s, "weekmail", "oefenen", 0);
    await runWeekmail(s.ctx());
    const [m] = await s.deliver();
    expect(m!.text).not.toContain("Toets breuken"); expect(m!.text).not.toContain("Oefen tafels");
  });
  it("Wandscherm off hides it from the Saturday mail even with Weekmail on", async () => {
    const s = setup(); await seed(s); await flip(s, "wall", "test", 0);
    await runWeekmail(s.ctx());
    const [m] = await s.deliver();
    expect(m!.text).not.toContain("Toets breuken"); expect(m!.text).toContain("Oefen tafels");
  });
  it("the Sunday digest follows Weekmail alone: Wandscherm off keeps it, Weekmail off drops it", async () => {
    const run = async (cal: string) => {
      const s = setup("2026-12-06T06:00:00Z"); await seed(s); await flip(s, cal, "test", 0); await flip(s, cal, "oefenen", 0);
      await runDigest(s.ctx());
      const [m] = await s.deliver();
      return m!.text;
    };
    const wall = await run("wall");
    expect(wall).toContain("Toets breuken"); expect(wall).toContain("Oefen tafels");
    const mail = await run("weekmail");
    expect(mail).not.toContain("Toets breuken"); expect(mail).not.toContain("Oefen tafels");
  });
  it("PAUSED still wins over any switch", async () => {
    const s = setup(SLOT, { PAUSED: "weekmail" }); await seed(s);
    expect(await runWeekmail(s.ctx())).toBe(0);
  });
});
