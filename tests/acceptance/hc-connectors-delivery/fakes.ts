// Shared fakes for the hc-connectors acceptance tests (PRD hc-connectors-delivery). Public surface only: the HTTP outbox zone
// /api/delivery/v1 (ADR 0007) and createTestApp(). The fake Calendar connector models the REAL surface found in the live check (S1):
// no client-supplied event id, no extendedProperties, the item key lives in the description marker, events are listed by
// calendarId + time window, get/delete by id, availability busy|free. The fake Gmail connector only sends or drafts.
export const DELIVERY_TOKEN = "test-delivery-token-0123456789abcdef0123456789abcdef";
export const PARENTS = ["parent-a@example.test", "parent-b@example.test"];
export const CAL_IDS = { family: "cal-family-id", work: "cal-work-id" } as const;

export type FakeEvent = {
  id: string; calendarId: string; summary: string; description: string; start: string; end?: string; allDay?: boolean;
  attendees: string[]; availability: "busy" | "free"; status: "confirmed" | "cancelled";
};

export class FakeCalendar {
  events: FakeEvent[];
  n = 0;
  updates = 0;
  creates = 0;
  /** Simulate a connector that drops the description (so the marker cannot be found). */
  dropDescription = false;
  constructor(events: FakeEvent[] = []) { this.events = events; }
  create(a: { calendarId: string; summary: string; description?: string; start: string; end?: string; allDay?: boolean; attendees?: string[]; availability?: "busy" | "free" }) {
    const e: FakeEvent = { id: `evt-${++this.n}`, calendarId: a.calendarId, summary: a.summary, description: this.dropDescription ? "" : a.description ?? "", start: a.start, end: a.end, allDay: a.allDay, attendees: a.attendees ?? [], availability: a.availability ?? "busy", status: "confirmed" };
    this.events.push(e);
    this.creates++;
    return e;
  }
  /** list_events: by calendarId and a time window only (never the primary calendar). */
  list(a: { calendarId: string; timeMin: string; timeMax: string }) {
    const lo = Date.parse(a.timeMin), hi = Date.parse(a.timeMax);
    return this.events.filter((e) => e.calendarId === a.calendarId && e.status !== "cancelled" && Date.parse(e.start) >= lo && Date.parse(e.start) <= hi);
  }
  get(id: string) { return this.events.find((e) => e.id === id && e.status !== "cancelled"); }
  update(id: string, patch: Partial<FakeEvent>) { const e = this.get(id); if (!e) return undefined; Object.assign(e, patch); this.updates++; return e; }
  delete(id: string) { const e = this.get(id); if (!e) return false; e.status = "cancelled"; return true; }
}

export class FakeGmail {
  sent: { id: string; to: string; subject: string; text: string }[] = [];
  drafts: { id: string; to: string; subject: string; text: string }[] = [];
  n = 0;
  send(m: { to: string; subject: string; text: string }) { const r = { id: `msg-${++this.n}`, ...m }; this.sent.push(r); return r; }
  createDraft(m: { to?: string; subject: string; text: string }) { const r = { id: `drf-${++this.n}`, to: m.to ?? "", subject: m.subject, text: m.text }; this.drafts.push(r); return r; }
}

const addrOf = (a: any): string => (typeof a === "string" ? a : String(a?.email ?? a?.address ?? ""));
const markerOf = (idemKey: string) => `[parent-os:key=${idemKey}]`;
const day = (s: string) => s.slice(0, 10);
const shift = (iso: string, d: number) => new Date(Date.parse(day(iso) + "T12:00:00Z") + d * 86400000).toISOString();

export interface RunnerOpts {
  calendar: FakeCalendar;
  gmail?: FakeGmail;
  calendarIds?: Record<string, string>;
  allowedTo?: string[];
  limit?: number;
  /** Stop after the connector call, before the ack (a crash). */
  crashAfterConnector?: boolean;
  /** Wrong echo (to test the app's refusal). */
  echoOverride?: (item: any) => any;
}

/** One pass of a fake delivery run, following the run contract of ADR 0007. Returns what it saw and acked. */
export async function runDelivery(t: { request: (p: string, i?: RequestInit) => Response | Promise<Response> }, o: RunnerOpts) {
  const call = (path: string, body: unknown, token = DELIVERY_TOKEN) =>
    Promise.resolve(t.request(`/api/delivery/v1${path}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) }));
  const ids = o.calendarIds ?? CAL_IDS;
  const claimRes = await call("/outbox/claim", { limit: o.limit ?? 20 });
  const claim: any = claimRes.status === 200 ? await claimRes.json() : { items: [] };
  const acks: { item: any; status: number; sent: any }[] = [];
  for (const item of claim.items ?? []) {
    const p = item.payload ?? {};
    let result: "done" | "gone" | "failed" = "done";
    let externalId: string | undefined;
    let code: string | undefined;
    let echo: any = {};
    if (item.op === "mail.send") {
      echo = { to: p.to };
      if (!(o.allowedTo ?? PARENTS).includes(p.to)) { result = "failed"; code = "not_allowlisted"; }
      else { const m = o.gmail!.send({ to: p.to, subject: p.subject, text: p.text }); externalId = m.id; }
    } else {
      echo = { calendarKey: p.calendarKey, attendees: (p.attendees ?? []).map(addrOf) };
      const calendarId = ids[p.calendarKey];
      if (!calendarId) { result = "failed"; code = "not_allowlisted"; }
      else if (item.op === "event.create") {
        const marker = markerOf(item.idemKey);
        const win = { calendarId, timeMin: shift(p.start, -1), timeMax: shift(p.start, 2) };
        const inWin = o.calendar.list(win);
        const hit = inWin.find((e) => e.description.includes(marker)) ?? inWin.find((e) => e.summary === p.title && day(e.start) === day(p.start));
        if (hit) {
          o.calendar.update(hit.id, { summary: p.title, description: p.description, start: p.start, end: p.end, attendees: (p.attendees ?? []).map(addrOf), availability: p.busy ? "busy" : "free" });
          externalId = hit.id;
        } else {
          externalId = o.calendar.create({ calendarId, summary: p.title, description: p.description, start: p.start, end: p.end, allDay: p.allDay, attendees: (p.attendees ?? []).map(addrOf), availability: p.busy ? "busy" : "free" }).id;
        }
      } else if (item.op === "event.update") {
        const e = o.calendar.get(p.externalId);
        if (!e) result = "gone";
        else { o.calendar.update(e.id, { summary: p.title, description: p.description, start: p.start, end: p.end, attendees: (p.attendees ?? []).map(addrOf), availability: p.busy ? "busy" : "free" }); externalId = e.id; }
      } else if (item.op === "event.cancel") {
        if (!o.calendar.delete(p.externalId)) result = "gone"; else externalId = p.externalId;
      }
    }
    if (o.crashAfterConnector) throw new Error("crash before ack");
    const sent = { idemKey: item.idemKey, result, externalId, code, echo: o.echoOverride ? o.echoOverride(item) : echo };
    const res = await call(`/outbox/${item.id}/ack`, sent);
    acks.push({ item, status: res.status, sent });
  }
  return { claimStatus: claimRes.status, items: (claim.items ?? []) as any[], acks };
}

/**
 * Drain step for the older (locked) invite and digest acceptance tests: delivery is asynchronous now, so after the publisher or
 * digest job runs, a fake delivery run carries the outbox into the stand-in calendar (t.standins.calendar.events) and
 * the stand-in outbox (t.standins.outbox.sent), in the shape those tests already read.
 */
export async function drainOutbox(t: { request: any; env: any; standins: any }) {
  (t.env as any).DELIVERY_TOKEN ??= DELIVERY_TOKEN;
  const token = (t.env as any).DELIVERY_TOKEN as string;
  const call = async (path: string, body: unknown) =>
    t.request(`/api/delivery/v1${path}`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body) }) as Promise<Response>;
  const store: any[] = t.standins.calendar.events;
  for (let pass = 0; pass < 5; pass++) {
    const r = await call("/outbox/claim", { limit: 20 });
    if (r.status === 404 && pass === 0) return; // no delivery zone yet: the publisher still writes the stand-in directly
    if (r.status !== 200) throw new Error(`drainOutbox: claim answered ${r.status}`);
    const { items } = (await r.json()) as any;
    if (!items.length) break;
    for (const item of items) {
      const p = item.payload ?? {};
      let externalId: string | undefined;
      let result: "done" | "gone" = "done";
      let echo: any;
      if (item.op === "mail.send") {
        t.standins.outbox.sent.push({ to: p.to, subject: p.subject, text: p.text, body: p.text });
        externalId = `msg-${t.standins.outbox.sent.length}`;
        echo = { to: p.to };
      } else {
        echo = { calendarKey: p.calendarKey, attendees: (p.attendees ?? []).map(addrOf) };
        const ev = { id: `standin-${item.id}`, calendarKey: p.calendarKey, title: p.title, description: p.description, start: p.start, end: p.end, allDay: p.allDay, attendees: p.attendees ?? [], busy: p.busy, status: "confirmed" };
        if (item.op === "event.create") { store.push(ev); externalId = ev.id; }
        else {
          const i = store.findIndex((e) => e.id === p.externalId);
          if (i < 0) result = "gone";
          else { externalId = p.externalId; if (item.op === "event.update") store[i] = { ...ev, id: p.externalId }; else store.splice(i, 1); }
        }
      }
      const a = await call(`/outbox/${item.id}/ack`, { idemKey: item.idemKey, result, externalId, echo });
      if (a.status >= 300) throw new Error(`drainOutbox: ack answered ${a.status}`);
    }
  }
}
