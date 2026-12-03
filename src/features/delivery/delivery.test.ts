import { describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp, TEST_AUTOMATION_TOKEN } from "../../platform/testing";
import { createOutbox, LEASE_SECONDS, MAX_ATTEMPTS, MAIL_EXPIRY_MS, PayloadError } from "./domain/outbox";
import { HALT_REASON, isHalted } from "./halt";

const TOKEN = "d".repeat(40);
const A = "parent-a@example.test";

function setup(env: Record<string, string> = {}) {
  const t = createTestApp({ env: { DELIVERY_TOKEN: TOKEN, ...env } as never });
  const outbox = createOutbox(t.db, t.clock);
  const post = (path: string, body: unknown, token: string | null = TOKEN) =>
    t.request(`/api/delivery/v1${path}`, { method: "POST", headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), "content-type": "application/json" }, body: JSON.stringify(body) });
  const claim = async () => ((await (await post("/outbox/claim", { limit: 20 })).json()) as { items: { id: string; op: string; idemKey: string; payload: any }[] }).items;
  const advance = (s: number) => t.clock.set(new Date(t.clock.now().getTime() + s * 1000).toISOString());
  const ev = (key: string, op: "event.create" | "event.update" | "event.cancel" = "event.create") =>
    outbox.enqueue({ op, target: "family", itemKey: key, payload: (k) => ({ calendarKey: "family", marker: k, title: key, attendees: [A], externalId: "e1" }) });
  const mail = (to = A, text = "hi") => outbox.enqueue({ op: "mail.send", target: "digest:2026-12-07", itemKey: to, payload: () => ({ to, subject: "s", text }) });
  return { t, outbox, post, claim, advance, ev, mail };
}

describe("quiet kinds at claim time (incident 2026-12-03)", () => {
  it("a pending holiday item queued with parents is served with attendees [] and notify false; the echo [] is accepted", async () => {
    const s = setup();
    const store = createStore(s.t.db, s.t.clock);
    const { date } = await store.createDate({ title: "Vakantie", start: "2026-12-21", allDay: true, kind: "holiday", visibility: "family", status: "confirmed" });
    await s.ev(date.id);
    const [i] = await s.claim();
    expect(i!.payload.attendees).toEqual([]);
    expect(i!.payload.notify).toBe(false);
    const r = await s.post(`/outbox/${i!.id}/ack`, { idemKey: i!.idemKey, result: "done", externalId: "x", echo: { calendarKey: "family", attendees: [] } });
    expect(r.status).toBe(200);
  });
  it("a queued event.cancel of a holiday is rewritten, also when the Date was deleted before the claim", async () => {
    const s = setup();
    const store = createStore(s.t.db, s.t.clock);
    const { date } = await store.createDate({ title: "Vakantie", start: "2026-12-21", allDay: true, kind: "holiday", visibility: "family", status: "confirmed" });
    await s.ev(date.id, "event.cancel");
    const [i] = await s.claim();
    expect(i!.payload).toMatchObject({ attendees: [], notify: false });
    // history of a quiet item survives the Date: a later cancel is quiet without the Date row
    await s.t.db.prepare("DELETE FROM dates WHERE id = ?").bind(date.id).run();
    await s.post(`/outbox/${i!.id}/ack`, { idemKey: i!.idemKey, result: "failed", code: "x" });
    await s.t.db.prepare("UPDATE deliveries SET state = 'superseded' WHERE id = ?").bind(i!.id).run();
    await s.outbox.enqueue({ op: "event.cancel", target: "family", itemKey: date.id, payload: () => ({ calendarKey: "family", attendees: [A], externalId: "e1" }) });
    const [j] = await s.claim();
    expect(j!.payload.attendees).toEqual([]);
  });
  it("other kinds keep their parents", async () => {
    const s = setup();
    const store = createStore(s.t.db, s.t.clock);
    const { date } = await store.createDate({ title: "Oudergesprek", start: "2026-12-21", allDay: true, kind: "event", visibility: "family", status: "confirmed" });
    await s.ev(date.id);
    const [i] = await s.claim();
    expect(i!.payload.attendees).toEqual([A]);
  });
});

describe("outbox repo", () => {
  it("coalesces: a newer plan replaces a pending item; a claimed item defers the new one", async () => {
    const s = setup();
    const a = await s.ev("k1"); const b = await s.ev("k1");
    expect(a.kind).toBe("queued"); expect(b.kind).toBe("queued");
    expect((await s.outbox.get((a as { id: string }).id))!.state).toBe("superseded");
    expect(await s.claim()).toHaveLength(1);
    expect((await s.ev("k1")).kind).toBe("deferred");
    expect((await s.outbox.withdraw("family", "k1"))).toBe(false);
  });

  it("claims oldest first with a lease and puts expired events back, failing after the attempt limit", async () => {
    const s = setup();
    await s.ev("k1"); await s.ev("k2");
    const first = await s.claim();
    expect(first.map((i) => i.payload.title)).toEqual(["k1", "k2"]);
    expect(await s.claim()).toHaveLength(0); // leased
    for (let n = 1; n < MAX_ATTEMPTS; n++) {
      s.advance(LEASE_SECONDS + 1);
      expect(await s.claim()).toHaveLength(2);
    }
    s.advance(LEASE_SECONDS + 1);
    expect(await s.claim()).toHaveLength(0);
    const rows = await s.outbox.attention();
    expect(rows.map((r) => r.state)).toEqual(["failed", "failed"]);
    expect(rows[0]!.code).toBe("lease_expired");
  });

  it("acking twice is a no-op and a failed event ack goes back to pending", async () => {
    const s = setup();
    await s.ev("k1");
    const [i] = await s.claim();
    const ack = (result: string, code?: string) => s.post(`/outbox/${i!.id}/ack`, { idemKey: i!.idemKey, result, externalId: "x", code, echo: { calendarKey: "family", attendees: [A] } });
    expect((await ack("failed", "connector_down")).status).toBe(200);
    expect((await s.claim()).map((x) => x.id)).toEqual([i!.id]); // retried, same item and key
    expect((await ack("done")).status).toBe(200);
    expect((await ack("done")).status).toBe(200);
    expect((await ack("failed", "late")).status).toBe(200);
    expect((await s.outbox.get(i!.id))!.state).toBe("done");
    expect((await s.outbox.get(i!.id))!.code).toBeNull();
  });

  it("mail is at-most-once: a claimed mail without an ack becomes uncertain and is never offered again; old pending mail expires", async () => {
    const s = setup();
    await s.mail();
    expect(await s.claim()).toHaveLength(1);
    s.advance(LEASE_SECONDS + 1);
    expect(await s.claim()).toHaveLength(0);
    expect((await s.outbox.attention())[0]).toMatchObject({ op: "mail.send", state: "uncertain" });
    expect(await s.outbox.open("digest:2026-12-07", A)).toBeNull();
    expect((await s.outbox.latest("digest:2026-12-07", A))!.state).toBe("uncertain");
    const s2 = setup();
    await s2.mail();
    s2.advance(MAIL_EXPIRY_MS / 1000 + 1);
    expect(await s2.claim()).toHaveLength(0);
    expect((await s2.outbox.attention())[0]!.state).toBe("expired");
  });

  it("a failed mail ack is uncertain (the send may have gone out) unless the run refused before sending; mail over 96 KB is refused", async () => {
    const s = setup();
    await s.mail();
    const [m] = await s.claim();
    await s.post(`/outbox/${m!.id}/ack`, { idemKey: m!.idemKey, result: "failed", code: "send_error", echo: {} });
    expect((await s.outbox.get(m!.id))!.state).toBe("uncertain");
    expect(await s.claim()).toHaveLength(0);
    await s.mail(A, "again");
    const [n] = await s.claim();
    await s.post(`/outbox/${n!.id}/ack`, { idemKey: n!.idemKey, result: "failed", code: "not_allowlisted", echo: {} });
    expect((await s.outbox.get(n!.id))!.state).toBe("failed");
    await expect(s.mail(A, "x".repeat(97 * 1024))).rejects.toThrow(PayloadError);
  });

  it("an ack for an item that was never claimed (pending) is refused with 409 and changes nothing", async () => {
    const s = setup();
    const q = (await s.ev("k1")) as { id: string; idemKey: string };
    const r = await s.post(`/outbox/${q.id}/ack`, { idemKey: q.idemKey, result: "done", externalId: "x", echo: { calendarKey: "family", attendees: [A] } });
    expect(r.status).toBe(409);
    expect((await s.outbox.get(q.id))!.state).toBe("pending");
  });

  it("allows only one open item per plan item at the database level", async () => {
    const s = setup();
    await s.ev("k1");
    await expect(s.t.db.prepare("INSERT INTO deliveries (id, op, target, item_key, idem_key, payload, state, created_at, updated_at) VALUES ('z','event.create','family','k1','zz','{}','pending','n','n')").run()).rejects.toThrow();
  });
});

describe("delivery zone", () => {
  it("accepts only DELIVERY_TOKEN and the automation zone only AUTOMATION_TOKEN", async () => {
    const s = setup();
    for (const tok of [null, "nope", TEST_AUTOMATION_TOKEN]) expect((await s.post("/outbox/claim", { limit: 1 }, tok)).status).toBe(401);
    expect((await s.post("/outbox/claim", { limit: 1 })).status).toBe(200);
    const start = (token: string) => s.t.request("/api/automation/v1/runs", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: '{"automation":"triage"}' });
    expect((await start(TOKEN)).status).toBe(401);
    expect((await start(TEST_AUTOMATION_TOKEN)).status).toBe(201);
  });

  it("fails closed when the token is unset, short, or equal to the automation token", async () => {
    for (const env of [{ DELIVERY_TOKEN: "" }, { DELIVERY_TOKEN: "short" }, { DELIVERY_TOKEN: "t".repeat(40), AUTOMATION_TOKEN: "t".repeat(40) }] as Record<string, string>[]) {
      const s = setup(env);
      const tok = env.DELIVERY_TOKEN;
      expect((await s.post("/outbox/claim", { limit: 1 }, tok || "x")).status).toBe(401);
    }
  });

  it("kill switches: delivery empties claim but still takes acks; invites and digest filter by op", async () => {
    const s = setup();
    await s.ev("k1"); await s.mail();
    s.t.env.PAUSED = "delivery";
    expect(await s.claim()).toHaveLength(0);
    s.t.env.PAUSED = "invites";
    expect((await s.claim()).map((i) => i.op)).toEqual(["mail.send"]);
    s.t.env.PAUSED = "digest";
    expect((await s.claim()).map((i) => i.op)).toEqual(["event.create"]);
  });

  it("echo mismatch is refused (422), trips the halt flag and a review item, and the outbox serves nothing until the item is cleared", async () => {
    const s = setup();
    await s.ev("k1"); await s.ev("k2");
    const [i] = await s.claim();
    const r = await s.post(`/outbox/${i!.id}/ack`, { idemKey: i!.idemKey, result: "done", externalId: "x", echo: { calendarKey: "personal-evil", attendees: [A] } });
    expect(r.status).toBe(422);
    expect((await s.outbox.get(i!.id))!.state).toBe("claimed");
    expect(await isHalted(s.t.db)).toBe(true);
    s.advance(LEASE_SECONDS + 1);
    expect(await s.claim()).toHaveLength(0);
    const store = createStore(s.t.db, s.t.clock);
    const open = (await store.listReviewItems("open")).filter((x) => x.reason === HALT_REASON);
    expect(open).toHaveLength(1);
    await store.setReviewState(open[0]!.id, "rejected");
    expect(await isHalted(s.t.db)).toBe(false);
    expect((await s.claim()).length).toBeGreaterThan(0);
  });

  it("rejects an ack with a wrong key (409), an unknown id (404), a superseded item (409) and a bad body (400)", async () => {
    const s = setup();
    await s.ev("k1");
    const [i] = await s.claim();
    const echo = { calendarKey: "family", attendees: [A] };
    expect((await s.post(`/outbox/${i!.id}/ack`, { idemKey: "other", result: "done", externalId: "x", echo })).status).toBe(409);
    expect((await s.post(`/outbox/nope/ack`, { idemKey: i!.idemKey, result: "done", externalId: "x", echo })).status).toBe(404);
    expect((await s.post(`/outbox/${i!.id}/ack`, { idemKey: i!.idemKey, result: "maybe", echo })).status).toBe(400);
    expect((await s.post(`/outbox/${i!.id}/ack`, { idemKey: i!.idemKey, result: "done", echo })).status).toBe(400); // create needs the event id
    await s.ev("k2"); // pending, then replaced
    const b = await s.ev("k2");
    const old = await s.outbox.get(((await s.outbox.latest("family", "k2")) as { id: string }).id);
    expect(b.kind).toBe("queued");
    const sup = (await s.t.db.prepare("SELECT * FROM deliveries WHERE state = 'superseded'").first<{ id: string; idem_key: string }>())!;
    expect((await s.post(`/outbox/${sup.id}/ack`, { idemKey: sup.idem_key, result: "done", externalId: "x", echo })).status).toBe(409);
    expect(old).toBeTruthy();
  });

  it("finish writes a run report for automation delivery with counts, tokens and error codes", async () => {
    const s = setup();
    await s.ev("k1");
    const [i] = await s.claim();
    await s.post(`/outbox/${i!.id}/ack`, { idemKey: i!.idemKey, result: "failed", code: "connector_down", echo: {} });
    expect((await s.post("/finish", { tokensIn: 5, tokensOut: 2, counts: { delivered: 0, errors: 1 } })).status).toBe(200);
    expect((await s.post("/finish", { tokensIn: 5, tokensOut: 2, counts: { "bad key": 1 } })).status).toBe(400);
    const r = (await createStore(s.t.db, s.t.clock).listRunReports()).find((x) => x.automation === "delivery")!;
    expect(r).toMatchObject({ status: "partial", tokens_in: 5, tokens_out: 2 });
    expect(r.errors[0]).toMatch(/:connector_down$/);
    expect(r.counts).toEqual({ delivered: 0, errors: 1 });
  });

  it("the app view lists what needs a look without payload content", async () => {
    const s = setup();
    await s.mail();
    await s.claim();
    s.advance(LEASE_SECONDS + 1);
    await s.claim();
    const cookie = (await import("../../../tests/acceptance/hc-phase1-foundation/helpers")).signIn;
    const c = await cookie(s.t, A);
    const j = await (await s.t.request("/api/app/delivery", { headers: { cookie: c } })).json() as any;
    expect(j.attention[0]).toMatchObject({ op: "mail.send", state: "uncertain" });
    expect(JSON.stringify(j)).not.toContain("hi");
  });
});
