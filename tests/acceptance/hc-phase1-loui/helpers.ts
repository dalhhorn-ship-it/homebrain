// Helpers for hc-phase1-loui acceptance tests (HC-14 printable week, HC-15 wall mode). Public surface only: createTestApp(), HTTP, store API.
// Assumed routes (PRD names none, see manifest questions): GET /api/app/loui-week (HTML, parent session);
// POST /api/app/wall-links {mode:"family"|"loui"} -> {id, token, url?}; DELETE /api/app/wall-links/:id; wall page GET /api/wall/<token> (HTML).
import { createTestApp } from "../../../src/platform/testing";
import { signIn } from "../hc-phase1-foundation/helpers";

export const NOW = "2026-12-02T10:00:00+01:00"; // Wednesday; week = 30 Nov - 6 Dec

export async function setup() {
  const t = createTestApp({ now: NOW });
  const { createStore } = await import("../../../src/core");
  const store = createStore(t.db, t.clock);
  const cookie = await signIn(t, "parent-a@example.test");
  const hdr = { cookie, origin: "http://localhost", "content-type": "application/json" };
  const text = async (res: Response) => res.text();
  const week = () => t.request("/api/app/loui-week", { headers: { cookie } });
  const link = async (mode?: "family" | "loui") => {
    const res = await t.request("/api/app/wall-links", { method: "POST", headers: hdr, body: JSON.stringify(mode ? { mode } : {}) });
    const body: any = await res.json();
    const token: string = body.token ?? String(body.url ?? "").split("/").filter(Boolean).pop();
    const path: string = typeof body.url === "string" && body.url.startsWith("/") ? body.url : `/api/wall/${token}`;
    return { status: res.status, body, id: body.id ?? token, token, path };
  };
  const revoke = (id: string) => t.request(`/api/app/wall-links/${id}`, { method: "DELETE", headers: hdr });
  const wall = (path: string) => t.request(path);
  return { t, store, cookie, hdr, text, week, link, revoke, wall };
}
export const kidIds = async (s: Awaited<ReturnType<typeof setup>>) => {
  const [loui, edial] = await s.store.kids();
  return { loui: loui!.id, edial: edial!.id };
};
