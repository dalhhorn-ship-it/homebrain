// HC-11: invite publisher job (single writer of calendar events) plus a small read API for Meer -> Automatisering.
import { Hono } from "hono";
import { createStore, type Store } from "../../core/store";
import { paused, type Env } from "../../env";
import type { Clock } from "../../platform/clock";
import type { Db } from "../../platform/db";
import type { AppEnv, DeliveryItem, Feature, JobContext } from "../../platform/feature";
import { createOutbox } from "../delivery/domain/outbox";
import { sweepAndNotify } from "../delivery/hooks";
import { ConfigError, standinCalendar } from "./domain/adapter";
import { BUDGETS, applyDelivery, inviteStates, monthToDate, publish } from "./domain/publisher";
import { currentParent } from "../auth/server";
import { loadSettings, mayEdit, parseCalendar, parseKind, saveSetting } from "./domain/settings";
import { familyTarget, workTargets, type CalendarTarget } from "./domain/targets";

/** Targets from every feature that exports `calendarTargets` (HC-12 adds the work targets this way). */
async function registeredTargets(): Promise<CalendarTarget[]> {
  const { features } = await import("../../generated/features.server");
  const all: CalendarTarget[] = [];
  for (const f of Object.values(features)) if (Array.isArray(f.calendarTargets)) all.push(...(f.calendarTargets as CalendarTarget[]));
  return all;
}

export interface RunOptions { env: Env; db: Db; clock: Clock; targets?: CalendarTarget[] }

/** One publisher run: plans the calendars into the outbox (ADR 0007). Writes a run report (automation "invites") only when something happened. */
export async function runPublisher(o: RunOptions, store: Store = createStore(o.db, o.clock)): Promise<{ reported: boolean }> {
  if (paused(o.env, "invites")) return { reported: false }; // kill switch (PAUSED): stop enqueueing
  const startedAt = o.clock.now().toISOString();
  let res;
  try {
    const targets = o.targets ?? await registeredTargets();
    await sweepAndNotify({ env: o.env, db: o.db, clock: o.clock, log: { info() {}, error() {} } });
    res = await publish({ env: o.env, db: o.db, clock: o.clock, store, outbox: createOutbox(o.db, o.clock), targets });
  } catch (e) {
    const config = e instanceof ConfigError; // refuses to run, with a clear error in the run report
    const why = e instanceof ConfigError ? e.code : "publisher_failed";
    const r = await store.createRunReport({ automation: "invites", startedAt });
    await store.updateRunReport(r.id, { finishedAt: startedAt, status: "error", counts: {}, errors: [`run:${why}`] });
    if (!config) throw e;
    return { reported: true };
  }
  const c = res.counts;
  const active = c.sent + c.updated + c.cancelled + c.failed + c.hidden + res.newlyHeld > 0;
  if (!active) return { reported: false };
  const r = await store.createRunReport({ automation: "invites", startedAt });
  const mtd = await monthToDate(o.db, o.clock);
  await store.updateRunReport(r.id, {
    finishedAt: o.clock.now().toISOString(), status: res.errors.length ? "partial" : "ok",
    counts: { ...c, familyMonth: mtd.family.sent, familyBudget: BUDGETS.family, workMonth: mtd.work.sent, workBudget: BUDGETS.work }, errors: res.errors,
  });
  return { reported: true };
}

const app = new Hono<AppEnv>();
/** Month-to-date budget and per-Date invite state, for the Automatisering page and Date detail. */
app.get("/invites", async (c) => {
  const db = c.get("db");
  const dates = await createStore(db, c.get("clock")).listDates();
  return c.json({ budget: await monthToDate(db, c.get("clock")), states: await inviteStates(db, dates.map((d) => d.id)) });
});

/** HC-23: which date kinds become invites, per calendar. Either parent edits Gezin; a parent edits only their own personal row. */
app.get("/settings/calendars", async (c) => c.json({ calendars: await loadSettings(c.get("db")) }));
app.put("/settings/calendars", async (c) => {
  const b = (await c.req.json().catch(() => null)) as { calendar?: unknown; kind?: unknown; enabled?: unknown } | null;
  const cal = parseCalendar(b?.calendar); const kind = parseKind(b?.kind);
  if (!cal || !kind || typeof b?.enabled !== "boolean") return c.json({ message: "Ongeldige instelling" }, 400);
  const owner = currentParent(c)!.owner;
  if (!mayEdit(owner, cal)) return c.json({ message: "Dit is de agenda van de ander" }, 403);
  await saveSetting(c.get("db"), c.get("clock").now(), cal, kind, b.enabled, owner);
  return c.json({ calendars: await loadSettings(c.get("db")) });
});

export const feature: Feature = {
  routes: { app },
  jobs: [{ name: "invites", run: (ctx: JobContext) => runPublisher(ctx).then(() => undefined) }],
  calendarTargets: [familyTarget, ...workTargets],
  onDeliverySettled: (ctx: JobContext, item: DeliveryItem) => applyDelivery(ctx.db, ctx.clock, item),
  standins: { calendar: standinCalendar },
};
