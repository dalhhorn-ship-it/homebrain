// Review queue API (app zone, /api/app/review/*). The app guard already enforces session, same-origin and JSON on writes.
import { readJsonCapped } from "../../platform/body";
import { Hono, type Context } from "hono";
import { createStore } from "../../core/store";
import type { AppEnv, Feature } from "../../platform/feature";
import { acceptBody, createReviewService, MERGE_CLASH_MESSAGE } from "./domain/review";

const app = new Hono<AppEnv>();
const svc = (c: Context<AppEnv>) => {
  const clock = c.get("clock");
  return createReviewService(createStore(c.get("db"), clock), c.get("db"), () => clock.now().toISOString());
};
async function readJson(c: Context<AppEnv>): Promise<unknown> {
  return readJsonCapped(c);
}

app.get("/review", async (c) => c.json({ items: await svc(c).list() }));
app.get("/review/count", async (c) => c.json({ count: await svc(c).count() }));
app.get("/review/discarded", async (c) => c.json({ discarded: await svc(c).discarded() }));

app.post("/review/:id/accept", async (c) => {
  const p = acceptBody.safeParse((await readJson(c)) ?? {});
  if (!p.success) return c.json({ error: "invalid" }, 400);
  const r = await svc(c).accept(c.req.param("id"), p.data.edit ?? {}, p.data.decision);
  if (r === "not_found") return c.json({ error: "not_found" }, 404);
  if (r === "invalid") return c.json({ error: "invalid" }, 400);
  if (r === "conflict") return c.json({ error: "conflict", message: MERGE_CLASH_MESSAGE }, 409);
  return c.json({ ok: true });
});

app.post("/review/:id/discard", async (c) => {
  const r = await svc(c).discard(c.req.param("id"));
  if (r === "invalid") return c.json({ error: "invalid" }, 400);
  return r === "ok" ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404);
});

export const feature: Feature = { routes: { app } };
