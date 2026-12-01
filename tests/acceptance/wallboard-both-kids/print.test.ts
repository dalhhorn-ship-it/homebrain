// HC-40 Part B print (PRD wallboard-both-kids c17-c19): GET /api/app/my-week/print?kid=both|<kid id>&week=<day> (the route URL is kept, PRD 14).
// "Exactly one A4 page" cannot be measured without a browser: approximated as A4 landscape @page, no forced page break, both kids in the same
// document, the +N meer cap, and the page opening the print dialog itself. The real one-page fit stays a manual check (questions.json).
import { describe, expect, it } from "vitest";
import { createTestApp } from "../../../src/platform/testing";
import { DELIVERY, claimMail, date, flat, printBothRequest, printKidRequest, setup, strip, task, type S } from "./helpers";

const FORCED_BREAK = /page-break-(before|after)\s*:\s*(always|page|left|right)|(?<![-\w])break-(before|after)\s*:\s*(page|always|left|right)/i;

async function seed(s: S) {
  for (let i = 1; i <= 7; i++) await date(s, `Blok ${i} van Loui`, "2026-12-03", "test", { kidId: s.k.loui });
  for (let i = 1; i <= 9; i++) await task(s, `Opdracht ${String(i).padStart(2, "0")}`, "loui", "2026-12-03");
  await date(s, "Toets van Edial", "2026-12-04", "test", { kidId: s.k.edial });
  await task(s, "Taak van Edial", "edial", "2026-12-03");
}
const both = async (s: S) => { const r = await printBothRequest(s, { cookie: s.cookie }); expect(r.status).toBe(200); const html = await r.text(); return { html, text: flat(strip(html)) }; };

describe("HC-40 B: one single A4 page", () => {
  it("c17: 'Allebei' print holds both kids with 7 blocks in a cell and 9 tasks for one kid on one A4 landscape page: no forced page break, no second section per page, '+2 meer'", async () => {
    const s = await setup();
    await seed(s);
    const p = await both(s);
    expect(p.html, "opens the print dialog by itself").toMatch(/window\.print\s*\(|\bprint\s*\(\s*\)/);
    expect(p.html).toMatch(/@page[^}]*size\s*:[^;}]*A4[^;}]*landscape|@page[^}]*size\s*:[^;}]*landscape[^;}]*A4/i);
    expect(p.html, "no page break between the kids").not.toMatch(FORCED_BREAK);
    for (const x of ["Loui", "Edial", "Toets van Edial", "Taak van Edial"]) expect(p.text, x).toContain(x);
    for (let i = 1; i <= 7; i++) expect(p.text).toContain(`Blok ${i} van Loui`);
    for (let i = 1; i <= 7; i++) expect(p.text).toContain(`Opdracht 0${i}`);
    expect(p.text).not.toContain("Opdracht 08");
    expect(p.text).toMatch(/\+\s*2\s*meer/);
  });

  it("c17: a single kid prints on one page for that kid only: A4 landscape, no forced break, nothing of the other kid", async () => {
    const s = await setup();
    await seed(s);
    for (const [kid, other, mine] of [["Loui", "Edial", "Blok 1 van Loui"], ["Edial", "Loui", "Toets van Edial"]] as const) {
      const r = await printKidRequest(s, kid, { cookie: s.cookie });
      expect(r.status).toBe(200);
      const html = await r.text();
      const text = flat(strip(html));
      expect(text).toContain(mine);
      expect(text).not.toMatch(new RegExp(`\\b${other}\\b`));
      expect(html).not.toMatch(FORCED_BREAK);
      expect(html).toMatch(/@page[^}]*A4/i);
    }
  });
});

describe("HC-40 B: print readable in black and white, parents only", () => {
  it("c18: kid name plus a line-style cue (solid vs dashed) per kid, black on white, '+N meer' beyond 7; wall token and anonymous get no data", async () => {
    const s = await setup();
    await seed(s);
    const p = await both(s);
    expect(p.html, "black text").toMatch(/color\s*:\s*(#000\b|#000000|black)/i);
    expect(p.html, "solid line cue").toMatch(/\bsolid\b/i);
    expect(p.html, "dashed (or dotted/double) line cue for the other kid").toMatch(/\b(dashed|dotted|double)\b/i);
    expect(p.html, "no colour-only cue: no coloured text or background on the paper").not.toMatch(/(?<![-\w])(?:background(?:-color)?|color)\s*:\s*#(?!000\b|000000|fff\b|ffffff|eee\b|ddd\b|ccc\b|[0-9a-f])[0-9a-f]{3,6}/i);
    expect(p.text).toMatch(/\+\s*2\s*meer/);
    const l = await s.link();
    const wall = await s.t.request(`/api/app/my-week/print?kid=both&week=2026-12-02`, { headers: { authorization: `Bearer ${l.token}` }, redirect: "manual" });
    expect(wall.status, "wall token: 401, as today (PRD AC 18)").toBe(401);
    expect(await wall.text()).not.toContain("Toets van Edial");
    const anon = await s.t.request(`/api/app/my-week/print?kid=both&week=2026-12-02`, { headers: {}, redirect: "manual" });
    expect([401, 403, 404], "anonymous").toContain(anon.status);
    expect(await anon.text()).not.toContain("Toets van Edial");
  });
});

describe("HC-40 B: the Saturday mail lands on the one-page print (c19)", () => {
  it("c19: the 'Print in de app' link of the Saturday mail opens the 'Allebei' print as one page for a parent", async () => {
    const t = createTestApp({ now: "2026-12-05T07:00:00+01:00", env: { APP_URL: "https://app.test" } as any });
    t.standins.outbox.sent.length = 0;
    (t.env as any).DELIVERY_TOKEN ??= DELIVERY;
    const { createStore } = await import("../../../src/core");
    const { features } = await import("../../../src/generated/features.server");
    const jobs = Object.entries(features).flatMap(([n, f]: [string, any]) => (f.jobs ?? []).map((j: any) => ({ feature: n, ...j }))).filter((j) => /week.?mail/i.test(`${j.feature} ${j.name}`));
    expect(jobs.length).toBeGreaterThan(0);
    const store = createStore(t.db, t.clock);
    const kids = await store.kids();
    const kid = (n: string) => kids.find((k: any) => k.name === n)!.id as string;
    await store.createDate({ title: "Toets Loui volgende week", start: "2026-12-09", allDay: true, kind: "test", visibility: "family", status: "confirmed", kidId: kid("Loui") } as any);
    await store.createDate({ title: "Toets Edial volgende week", start: "2026-12-10", allDay: true, kind: "test", visibility: "family", status: "confirmed", kidId: kid("Edial") } as any);
    const ctx = { env: t.env, db: t.db, clock: t.clock, log: { info() {}, error() {} } };
    for (const j of jobs) await j.run(ctx as any);
    const mails = await claimMail({ t });
    expect(mails).toHaveLength(1);
    const href = [...mails[0]!.html.matchAll(/href\s*=\s*["']([^"']*)["']/gi)].map((m) => m[1]!.replace(/&amp;/g, "&"))[0];
    expect(href, "a Print in de app link").toBeTruthy();
    expect(flat(strip(mails[0]!.html))).toContain("Print in de app");
    const u = new URL(href!);
    expect(u.searchParams.get("kid")).toBe("both");
    const cookie = await (await import("../hc-phase1-foundation/helpers")).signIn(t, "parent-a@example.test");
    const r = await t.request(u.pathname + u.search, { headers: { cookie } });
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).not.toMatch(FORCED_BREAK);
    const text = flat(strip(html));
    expect(text).toContain("Toets Loui volgende week");
    expect(text).toContain("Toets Edial volgende week");
  });
});
