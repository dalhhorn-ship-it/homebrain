// "Mijn week" (HC-37, HC-40, ADR 0016/0018). App zone: GET /api/app/my-week/print?kid=<id>|both&week=YYYY-MM-DD (A4 landscape; both = one page for the first two kids)
// and GET /api/app/my-week/week?kid=<id>|both&week= (the parent app view, same read as the wall, parent session only).
// The wall token never reaches this route (app zone, parent session).
// Job `weekmail`: Saturday WEEKMAIL_HOUR (Amsterdam, first tick, no jitter), one mail to Dan with the coming Monday-Sunday
// per kid, through the outbox (ADR 0007): at most once per week via the outbox row `weekmail:<monday>` (no ledger table).
import { Hono } from "hono";
import { createStore } from "../../core/store";
import { paused, type Env } from "../../env";
import { addDays, localParts, type Clock } from "../../platform/clock";
import type { Db } from "../../platform/db";
import { PRINT_PAGE_HEADER } from "../../platform/app";
import type { AppEnv, Feature, Job } from "../../platform/feature";
import { requireParents } from "../../core/parents";
import { safeAppUrl } from "../digest/server";
import { createOutbox, PayloadError } from "../delivery/domain/outbox";
import { sweepAndNotify } from "../delivery/hooks";
import { mondayOfWeek } from "../schedule/domain/week";
import type { MyWeek } from "./domain/my-week";
import { PRINT_CSP, renderPrint } from "./domain/print";
import { buildWeekmail, weekmailSlot, WEEKMAIL_HOUR } from "./domain/weekmail";
import { isCivilDay, loadMyWeekData, readWeek, weekFor } from "./load";

const app = new Hono<AppEnv>();

app.get("/my-week/print", async (c) => {
  const q = c.req.query("week");
  if (q !== undefined && !isCivilDay(q)) return c.json({ error: "invalid_week" }, 400);
  const data = await loadMyWeekData(c.get("db"), c.get("clock"));
  const day = q ?? data.today;
  const want = c.req.query("kid");
  const picked = want === undefined || want === "" ? data.kids.slice(0, 1) : want === "both" ? data.kids.slice(0, 2)
    : data.kids.filter((k) => k.id === want || k.name.toLowerCase() === want.toLowerCase());
  if (!picked.length) return c.json({ error: "unknown_kid" }, 404);
  const weeks = picked.map((k) => weekFor(data, k.id, mondayOfWeek(day), false)).filter((w): w is MyWeek => !!w);
  c.header("Content-Security-Policy", PRINT_CSP);
  c.header(PRINT_PAGE_HEADER, "1");
  return c.html(renderPrint(weeks, `Mijn week ${weeks.map((w) => w.kid.name).join(" en ")}`));
});

app.get("/my-week/week", async (c) => {
  const r = readWeek(await loadMyWeekData(c.get("db"), c.get("clock")), c.req.query("kid"), c.req.query("week"));
  return c.json(r.body, r.status);
});

const isWeekmailSlot = (now: Date): boolean => { const p = localParts(now); return p.weekday === 6 && p.hour === WEEKMAIL_HOUR; };

/** Returns the number of mails queued (0 or 1). Throws a clear error when the recipient config is unusable inside the Saturday slot. */
export async function runWeekmail(ctx: { env: Env; db: Db; clock: Clock }): Promise<number> {
  if (paused(ctx.env, "weekmail")) return 0; // kill switch (PAUSED=weekmail); PAUSED=digest does not touch this job
  const now = ctx.clock.now();
  let dan: { owner: string; email: string; active: boolean } | undefined;
  try { dan = (await requireParents(ctx.db, ctx.env)).find((p) => p.owner === "Dan"); } catch (e) {
    if (isWeekmailSlot(now)) throw new Error(`weekmail: ${e instanceof Error ? e.message : "parents unreadable"}`);
    return 0;
  }
  if (!dan) {
    if (isWeekmailSlot(now)) throw new Error("weekmail: no parent with owner Dan in parents settings, refusing to send");
    return 0;
  }
  if (!dan.active) return 0; // Dan switched off in Instellingen: no weekmail (HC-46)
  const saturday = weekmailSlot(now);
  if (!saturday) return 0;
  const monday = addDays(saturday, 2);
  const target = `weekmail:${monday}`;
  await sweepAndNotify({ ...ctx, log: { info() {}, error() {} } });
  const outbox = createOutbox(ctx.db, ctx.clock);
  // At-most-once: anything but a failed item (pending, claimed, done, uncertain, expired) blocks another one for this week.
  const last = await outbox.latest(target, dan.email);
  if (last && last.state !== "failed") return 0;
  const report = await createStore(ctx.db, ctx.clock).createRunReport({ automation: "weekmail" });
  let n = 0;
  let failure: string | null = null;
  try {
    const data = await loadMyWeekData(ctx.db, ctx.clock);
    const weeks = data.kids.map((k) => weekFor(data, k.id, monday, false, true)).filter((w): w is MyWeek => !!w);
    if (!weeks.length) return 0;
    const mail = buildWeekmail({ weeks, appUrl: safeAppUrl(ctx.env.APP_URL) });
    const q = await outbox.enqueue({ op: "mail.send", target, itemKey: dan.email, payload: () => ({ to: dan.email, subject: mail.subject, text: mail.text, html: mail.html }) });
    if (q.kind === "queued") n = 1;
    return n;
  } catch (e) {
    failure = e instanceof PayloadError ? "weekmail:too_large" : "weekmail:build_failed";
    if (e instanceof PayloadError) throw new Error("weekmail: mail too large");
    throw e;
  } finally {
    await createStore(ctx.db, ctx.clock).updateRunReport(report.id, { finishedAt: ctx.clock.now().toISOString(), status: failure ? "error" : "ok", counts: { queued: n }, errors: failure ? [failure] : [] });
  }
}

const job: Job = { name: "weekmail", run: async ({ env, db, clock }) => { await runWeekmail({ env, db, clock }); } };

export const feature: Feature = { routes: { app }, jobs: [job] };
