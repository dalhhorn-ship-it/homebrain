// Worker entry: fetch = Hono app, falling through to static PWA assets; scheduled = registered jobs every 15 min.
import { features } from "./generated/features.server";
import { jobPaused, standinInProduction, type Env } from "./env";
import { applySecurityHeaders, createApp } from "./platform/app";
import { nullSafeDb } from "./platform/db";
import { jobDue } from "./platform/feature";
import { systemClock } from "./platform/clock";
import { createLogger } from "./platform/logger";

const log = createLogger();

function applyHeaders(res: Response): Response {
  applySecurityHeaders(res.headers);
  return res;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (standinInProduction(env)) {
      // Check before serving static assets so a misconfigured deploy never serves anything (TD-003).
      log.error("standin_in_production", { code: "T15" });
      return applyHeaders(Response.json({ error: "misconfigured" }, { status: 503 }));
    }
    const app = createApp({ env, db: nullSafeDb(env.DB), clock: systemClock, features, log });
    const isApi = url.pathname === "/health" || url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/");
    if (!isApi && env.ASSETS && (request.method === "GET" || request.method === "HEAD")) {
      const res = await env.ASSETS.fetch(request);
      // Static assets bypass the app middleware, so apply the same hardening headers here.
      const out = new Response(res.body, res);
      applySecurityHeaders(out.headers);
      return out;
    }
    return app.fetch(request, env);
  },

  async scheduled(_event: unknown, env: Env): Promise<void> {
    const ctx = { env, db: nullSafeDb(env.DB), clock: systemClock, log };
    for (const f of Object.values(features)) {
      for (const job of f.jobs ?? []) {
        if (jobPaused(env, job.name)) { log.info("job_paused", { id: job.name }); continue; } // kill switch (PAUSED)
        if (!(await jobDue(job, ctx.db, ctx.clock.now()))) continue;
        try { await job.run(ctx); } catch (e) { log.error("job_failed", { code: e instanceof Error ? e.name : "error", id: job.name }); }
      }
    }
  },
};
