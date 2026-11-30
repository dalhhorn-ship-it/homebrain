// "Mijn week" (HC-37, ADR 0016). App zone: GET /api/app/my-week/print?kid=<id>|both&week=YYYY-MM-DD (A4 landscape, one page per kid).
// The wall token never reaches this route (app zone, parent session). Job: see weekmail below.
import { Hono } from "hono";
import { PRINT_PAGE_HEADER } from "../../platform/app";
import type { AppEnv, Feature } from "../../platform/feature";
import { mondayOfWeek } from "../schedule/domain/week";
import type { MyWeek } from "./domain/my-week";
import { PRINT_CSP, renderPrint } from "./domain/print";
import { isCivilDay, loadMyWeekData, weekFor } from "./load";

const app = new Hono<AppEnv>();

app.get("/my-week/print", async (c) => {
  const q = c.req.query("week");
  if (q !== undefined && !isCivilDay(q)) return c.json({ error: "invalid_week" }, 400);
  const data = await loadMyWeekData(c.get("db"), c.get("clock"));
  const day = q ?? data.today;
  const want = c.req.query("kid");
  const picked = want === undefined || want === "" ? data.kids.slice(0, 1) : want === "both" ? data.kids
    : data.kids.filter((k) => k.id === want || k.name.toLowerCase() === want.toLowerCase());
  if (!picked.length) return c.json({ error: "unknown_kid" }, 404);
  const weeks = picked.map((k) => weekFor(data, k.id, mondayOfWeek(day), false)).filter((w): w is MyWeek => !!w);
  c.header("Content-Security-Policy", PRINT_CSP);
  c.header(PRINT_PAGE_HEADER, "1");
  return c.html(renderPrint(weeks, `Mijn week ${weeks.map((w) => w.kid.name).join(" en ")}`));
});

export const feature: Feature = { routes: { app } };
