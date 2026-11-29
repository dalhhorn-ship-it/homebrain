// Local dev server (npm run dev): Node + @hono/node-server, in-memory node:sqlite, stand-ins. No workerd needed.
// Serves public/ statically and a placeholder app page until HC-9 delivers the shell.
import { existsSync, readFileSync } from "node:fs";
import { extname, isAbsolute, join, normalize, relative } from "node:path";
import { serve } from "@hono/node-server";
import { features } from "../generated/features.server";
import { createApp, applySecurityHeaders } from "../platform/app";
import { systemClock } from "../platform/clock";
import { applyMigrations } from "../platform/migrate";
import { NodeSqliteDb } from "../platform/node-sqlite";
import type { Env } from "../env";

const db = new NodeSqliteDb();
applyMigrations(db);
const env: Env = {
  DB: db,
  ENVIRONMENT: "development",
  ADAPTERS: "standin",
  AUTH_PROVIDER: "standin",
  PARENTS: JSON.stringify([{ email: "parent-a@example.test", owner: "Dan" }, { email: "parent-b@example.test", owner: "Partner" }]),
  AUTOMATION_TOKEN: process.env.AUTOMATION_TOKEN ?? "dev-automation-token",
  OFFICE_HOURS: "08:30-17:30",
};

const app = createApp({ env, db, clock: systemClock, features });
const PUBLIC = join(process.cwd(), "public");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png" };
const PLACEHOLDER = '<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Home Copilot</title><body><main><h1>Home Copilot</h1><p>De app-shell komt met HC-9.</p></main></body></html>';

function staticResponse(path: string): Response {
  const rel = normalize(path === "/" ? "/index.html" : path === "/wall" ? "/wall.html" : path).replace(/^(\.\.[/\\])+/, "");
  const file = join(PUBLIC, rel);
  let res: Response;
  const inside = relative(PUBLIC, file);
  if (inside !== "" && !inside.startsWith("..") && !isAbsolute(inside) && existsSync(file)) res = new Response(readFileSync(file), { headers: { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" } });
  else if (path === "/") res = new Response(PLACEHOLDER, { headers: { "Content-Type": TYPES[".html"]! } });
  else res = new Response("not found", { status: 404 });
  applySecurityHeaders(res.headers);
  return res;
}

const port = Number(process.env.PORT ?? 8787);
serve({
  port,
  fetch: (req) => {
    const p = new URL(req.url).pathname;
    if (p === "/health" || p.startsWith("/api/") || p.startsWith("/auth/")) return app.fetch(req, env);
    return staticResponse(p);
  },
});
console.log(`dev server on http://localhost:${port} (stand-ins, in-memory db)`);
