// + Plan API. App zone (/api/app/plan/*): the app guard already enforces session, same-origin and JSON on writes.
// Automation zone (/api/automation/v1/drafts*): the triage run reads open drafts and submits a parsed draft as a review item.
import { readJsonCapped } from "../../platform/body";
import { Hono, type Context } from "hono";
import { createStore } from "../../core/store";
import { todayLocal } from "../../platform/clock";
import type { AppEnv, Feature } from "../../platform/feature";
import { currentParent } from "../auth/server";
import { createPlanService, DEFAULT_LEVEL, draftBody, KIND_OF, PLAN_TYPES, projectBody, projectCardsBody, templateFor, TEMPLATES, TYPE_LABELS, undoBody } from "./domain/plan";

const svc = (c: Context<AppEnv>) => {
  const clock = c.get("clock");
  return createPlanService(createStore(c.get("db"), clock), c.get("db"), () => clock.now().toISOString());
};
async function readJson(c: Context<AppEnv>): Promise<unknown> {
  return readJsonCapped(c);
}
const bad = (c: Context<AppEnv>, message = "invalid") => c.json({ error: "invalid", message }, 400);

const app = new Hono<AppEnv>();

app.get("/plan/options", async (c) => {
  const s = svc(c);
  const today = todayLocal(c.get("clock"));
  return c.json({
    me: currentParent(c)!.owner,
    today,
    kids: await createStore(c.get("db"), c.get("clock")).kids(),
    projects: await s.listProjects(),
    types: PLAN_TYPES.map((id) => ({ id, label: TYPE_LABELS[id], kind: KIND_OF[id], level: DEFAULT_LEVEL[id], cards: TEMPLATES[id].length })),
  });
});

/** Prefilled prep cards for a type (editable in the form before saving). */
app.get("/plan/template", (c) => {
  const type = c.req.query("type") ?? "";
  const date = c.req.query("date") ?? "";
  if (!(PLAN_TYPES as readonly string[]).includes(type) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return bad(c);
  return c.json({ cards: templateFor(type as (typeof PLAN_TYPES)[number], c.req.query("title") ?? "", date, "Unassigned", todayLocal(c.get("clock"))) });
});

app.post("/plan", async (c) => {
  const r = await svc(c).save(await readJson(c), currentParent(c)!.owner);
  if (r.kind === "invalid") return bad(c, r.message);
  if (r.kind === "duplicate") return c.json({ error: "duplicate", dateId: r.dateId }, 409);
  return c.json({ dateId: r.dateId, cardIds: r.cardIds }, 201);
});

/** Undo of the last + Plan save: removes that Date and the prep cards the same save created (HC-32). */
app.post("/plan/undo", async (c) => {
  const p = undoBody.safeParse(await readJson(c));
  if (!p.success) return bad(c);
  const r = await svc(c).undo(p.data.dateId);
  if (r.kind === "changed") return c.json({ error: "changed" }, 409);
  return r.kind === "ok" ? c.json({ ok: true, cards: r.cards }) : c.json({ error: "not_found" }, 404);
});

app.get("/plan/drafts", async (c) => c.json({ drafts: await svc(c).openDrafts() }));
app.post("/plan/drafts", async (c) => {
  const p = draftBody.safeParse(await readJson(c));
  const r = p.success ? await svc(c).addDraft(p.data.text) : null;
  return r ? c.json(r, 201) : bad(c);
});
app.post("/plan/drafts/:id/discard", async (c) => ((await svc(c).discardDraft(c.req.param("id"))) ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404)));

app.get("/plan/projects", async (c) => c.json({ projects: await svc(c).listProjects() }));
app.post("/plan/projects", async (c) => {
  const p = projectBody.safeParse(await readJson(c));
  if (!p.success) return bad(c);
  const r = await svc(c).createProject(p.data.name);
  return r ? c.json(r, 201) : bad(c, "name invalid or already used");
});
app.post("/plan/projects/:id/cards", async (c) => {
  const p = projectCardsBody.safeParse(await readJson(c));
  if (!p.success) return bad(c);
  return (await svc(c).addCardsToProject(c.req.param("id"), p.data.cardIds)) === "ok" ? c.json({ ok: true }) : c.json({ error: "not_found" }, 404);
});

const auto = new Hono<AppEnv>();
auto.get("/drafts", async (c) => c.json({ drafts: (await svc(c).openDrafts()).map(({ id, text }) => ({ id, text })) }));
auto.post("/drafts/:id/proposal", async (c) => {
  const r = await svc(c).submitProposal(c.req.param("id"), await readJson(c));
  if (r.kind === "invalid") return bad(c, r.message);
  if (r.kind === "not_found") return c.json({ error: "not_found" }, 404);
  if (r.kind === "duplicate") return c.json({ outcome: "duplicate" });
  return c.json({ outcome: "review", reviewId: r.reviewId }, 201);
});

export const feature: Feature = { routes: { app, automation: auto } };
