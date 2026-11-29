// Test helper: a fake delivery run for unit tests. Claims the outbox over HTTP and carries items into the stand-in calendar,
// the way the real run does through the Calendar connector (ADR 0007). `failWhen` and `handDelete` come from the stand-in.
import type { StandinCalendar, StoredEvent } from "./adapter";

export const TEST_DELIVERY_TOKEN = "u".repeat(40);

interface Req { request: (p: string, i?: RequestInit) => Response | Promise<Response>; env: { DELIVERY_TOKEN?: string } }

export async function fakeDelivery(t: Req, cal: StandinCalendar, passes = 1): Promise<number> {
  t.env.DELIVERY_TOKEN ??= TEST_DELIVERY_TOKEN;
  const call = async (path: string, body: unknown) =>
    Promise.resolve(t.request(`/api/delivery/v1${path}`, { method: "POST", headers: { authorization: `Bearer ${t.env.DELIVERY_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(body) }));
  let n = 0;
  for (let pass = 0; pass < passes; pass++) {
    const { items } = (await (await call("/outbox/claim", { limit: 20 })).json()) as { items: { id: string; op: string; idemKey: string; payload: any }[] };
    for (const it of items) {
      const p = it.payload;
      const echo = it.op === "mail.send" ? { to: p.to } : { calendarKey: p.calendarKey, attendees: p.attendees };
      const ev = it.op === "mail.send" ? null : { calendar: p.calendarKey, title: p.title, description: p.description, start: p.start, end: p.end, allDay: p.allDay, attendees: p.attendees, busy: p.busy };
      let result: "done" | "gone" | "failed" = "done";
      let externalId: string | undefined;
      let code: string | undefined;
      if (ev && it.op !== "event.cancel" && cal.failWhen?.(ev as never)) { result = "failed"; code = "send_failed"; }
      else if (it.op === "event.create") { externalId = `ev-${cal.nextId++}`; cal.events.push({ ...ev!, id: externalId, status: "confirmed" } as StoredEvent); }
      else if (it.op === "event.update") {
        const i = cal.events.findIndex((e) => e.id === p.externalId);
        if (i < 0) result = "gone"; else { externalId = p.externalId; cal.events[i] = { ...ev!, id: externalId!, status: "confirmed" } as StoredEvent; }
      } else if (it.op === "event.cancel") {
        const e = cal.events.find((x) => x.id === p.externalId);
        if (!e) result = "gone"; else { e.status = "cancelled"; externalId = p.externalId; }
      } else externalId = `msg-${it.id}`;
      await call(`/outbox/${it.id}/ack`, { idemKey: it.idemKey, result, externalId, code, echo });
      n++;
    }
  }
  return n;
}
