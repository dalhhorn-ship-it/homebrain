import { beforeEach, describe, expect, it } from "vitest";
import { createStore } from "../../core/store";
import { createTestApp } from "../../platform/testing";
import { standinAuth } from "../auth/provider";
import { PRINT_CSP } from "./domain/week";

type T = ReturnType<typeof createTestApp>;
const cookieOf = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(name + "="))?.split(";")[0] ?? null;

async function signIn(t: T, email: string): Promise<string> {
  standinAuth.signedInAs = email;
  const login = await t.request("/auth/login");
  const loc = new URL(login.headers.get("location")!, "http://localhost");
  const cb = await t.request(loc.pathname + loc.search, { headers: { Cookie: cookieOf(login, "__Host-hc_oauth")! } });
  return cookieOf(cb, "__Host-hc_session")!;
}
beforeEach(() => { standinAuth.signedInAs = null; });

async function app() {
  const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" });
  const cookie = await signIn(t, "parent-a@example.test");
  const get = (path: string, headers: Record<string, string> = {}) => t.request(`/api/app/loui-week${path}`, { headers: { Cookie: cookie, ...headers } });
  return { t, cookie, get, store: createStore(t.db, t.clock) };
}

describe("loui-week routes", () => {
  it("denies without a session", async () => {
    const t = createTestApp({ now: "2026-12-02T10:00:00+01:00" });
    expect((await t.request("/api/app/loui-week")).status).toBe(401);
    expect((await t.request("/api/app/loui-week/print")).status).toBe(401);
  });
  it("400 on invalid week", async () => {
    const { get } = await app();
    expect((await get("?week=2026-13-45")).status).toBe(400);
    expect((await get("/print?week=nope")).status).toBe(400);
  });
  it("HTML by default, JSON with ?format=json or Accept", async () => {
    const { get } = await app();
    const html = await get("");
    expect(html.headers.get("content-type")).toContain("text/html");
    for (const res of [await get("?format=json"), await get("", { Accept: "application/json" })]) {
      expect(res.headers.get("content-type")).toContain("application/json");
      expect(((await res.json()) as any).weekStart).toBe("2026-11-30");
    }
    expect(((await (await get("?format=json&week=2026-12-10")).json()) as any).weekStart).toBe("2026-12-07");
  });
  it("/print returns A4 HTML with escaped titles; kid-less meenemen is not printed", async () => {
    const { get, store } = await app();
    await store.createDate({ title: "<script>x</script>", start: "2026-12-03", allDay: true, kind: "study_day", visibility: "family", status: "confirmed" });
    await store.createCard({ title: "Alleen ouder", type: "meenemen", due: "2026-12-03" });
    const res = await get("/print");
    const html = await res.text();
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(html).toContain("size:A4");
    expect(html).toContain("&lt;script&gt;");
    expect(html.match(/<script>/g)).toHaveLength(1); // only the Afdrukken script, never injected markup
    expect(html).not.toContain("Alleen ouder");
  });
  it("?kid= picks a kid by name or id, 404 for an unknown kid", async () => {
    const { get, store } = await app();
    const edial = (await store.kids()).find((k) => k.name === "Edial")!;
    for (const q of ["Edial", "edial", edial.id]) expect(((await (await get(`?format=json&kid=${q}`)).json()) as any).kid.name).toBe("Edial");
    expect(((await (await get("?format=json")).json()) as any).kid.name).toBe("Loui");
    expect((await get("?kid=Nobody")).status).toBe(404);
  });
  it("Edial's print page has icons, Loui's does not", async () => {
    const { get } = await app();
    expect(await (await get("/print?kid=Edial")).text()).toContain("🏫");
    expect(await (await get("/print?kid=Loui")).text()).not.toContain("🏫");
  });
});

describe("loui-week CSP (HC-33 review point 3)", () => {
  it("the print page keeps the hash-based policy, the JSON answer gets the default one", async () => {
    const { get } = await app();
    for (const path of ["", "/print"]) {
      const res = await get(path);
      expect(res.headers.get("content-security-policy")).toBe(PRINT_CSP);
      expect(res.headers.has("x-print-page")).toBe(false);
    }
    const json = await get("?format=json");
    expect(json.headers.get("content-security-policy")).toContain("script-src 'self';");
  });
});
